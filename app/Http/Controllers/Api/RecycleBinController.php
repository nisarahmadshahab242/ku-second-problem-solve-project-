<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Contract;
use App\Models\EvaluationForm;
use App\Models\InventoryItem;
use App\Models\InventoryLocation;
use App\Models\M2Form;
use App\Models\M3Form;
use App\Models\M3HForm;
use App\Models\Office;
use App\Models\OfficeCategory;
use App\Models\ProcurementOrder;
use App\Models\RfqForm;
use App\Models\User;
use App\Models\Vendor;
use App\Support\TableQuery;
use Illuminate\Http\Request;

class RecycleBinController extends Controller
{
    /**
     * Recycle-bin type registry. Each entry maps a type slug to the model,
     * eager-loaded relations, a display-name resolver and searchable columns.
     */
    private function binTypes(): array
    {
        return [
            'users' => [
                'model' => User::class,
                'with' => ['office'],
                'name' => fn ($i) => $i->name,
                'search' => ['name', 'username', 'email'],
            ],
            'companies' => [
                'model' => Company::class,
                'with' => ['vendor', 'procurementOrders', 'contracts'],
                'name' => fn ($i) => $i->legal_name,
                'search' => ['legal_name', 'registration_no', 'contact_person'],
            ],
            'contracts' => [
                'model' => Contract::class,
                'with' => ['company', 'award'],
                'name' => fn ($i) => $i->title,
                'search' => ['title', 'contract_no'],
            ],
            'orders' => [
                'model' => ProcurementOrder::class,
                'with' => ['office', 'company', 'createdBy'],
                'name' => fn ($i) => $i->title,
                'search' => ['title', 'order_no'],
            ],
            'vendors' => [
                'model' => Vendor::class,
                'with' => ['company'],
                'name' => fn ($i) => $i->company->legal_name ?? 'Unknown',
                'search' => ['account_no', 'tax_id'],
            ],
            'offices' => [
                'model' => Office::class,
                'with' => ['officeCategory'],
                'name' => fn ($i) => $i->name,
                'search' => ['name', 'code'],
            ],
            'office-categories' => [
                'model' => OfficeCategory::class,
                'with' => [],
                'name' => fn ($i) => $i->name,
                'search' => ['name', 'code'],
            ],
            'inventory-items' => [
                'model' => InventoryItem::class,
                'with' => ['inventoryLocation', 'supplierCompany'],
                'name' => fn ($i) => $i->name,
                'search' => ['name', 'code', 'category'],
            ],
            'inventory-locations' => [
                'model' => InventoryLocation::class,
                'with' => [],
                'name' => fn ($i) => $i->name,
                'search' => ['name', 'code'],
            ],
            'rfq-form' => [
                'model' => RfqForm::class,
                'with' => [],
                'name' => fn ($i) => $i->number,
                'search' => ['number', 'to_company', 'requesting_department'],
            ],
            'm2-form' => [
                'model' => M2Form::class,
                'with' => [],
                'name' => fn ($i) => $i->serial_number,
                'search' => ['serial_number', 'request_number', 'requester_person'],
            ],
            'evaluation-form' => [
                'model' => EvaluationForm::class,
                'with' => [],
                'name' => fn ($i) => $i->reference_number ?: $i->title,
                'search' => ['reference_number', 'title'],
            ],
            'm3-form' => [
                'model' => M3Form::class,
                'with' => [],
                'name' => fn ($i) => $i->number,
                'search' => ['number', 'ministry_organization', 'purchase_request_number'],
            ],
            'm3h-form' => [
                'model' => M3HForm::class,
                'with' => [],
                'name' => fn ($i) => $i->order_number,
                'search' => ['order_number', 'purchasing_ministry', 'purchase_request_number'],
            ],
        ];
    }

    private function shape(string $type, $item, callable $nameResolver): array
    {
        return [
            'id' => $item->id,
            'type' => $type,
            'name' => $nameResolver($item),
            'deleted_at' => $item->deleted_at,
            'data' => $item,
        ];
    }

    public function index(Request $request)
    {
        $type = (string) $request->input('type', 'all');
        $types = $this->binTypes();
        abort_unless($type === 'all' || isset($types[$type]), 404, 'Unknown recycle bin type.');

        $size = TableQuery::pageSize($request);
        $term = trim((string) $request->input('q', ''));

        // Single-type listing: paginate at the database level.
        if ($type !== 'all') {
            $cfg = $types[$type];
            $query = $cfg['model']::onlyTrashed()->with($cfg['with']);

            if ($term !== '') {
                $query->where(function ($w) use ($cfg, $term) {
                    foreach ($cfg['search'] as $col) {
                        $w->orWhere($col, 'like', "%{$term}%");
                    }
                });
            }

            $page = $query->orderByDesc('deleted_at')->paginate($size);
            $items = collect($page->items())
                ->map(fn ($item) => $this->shape($type, $item, $cfg['name']))
                ->values();

            return response()->json(['data' => $items, 'meta' => TableQuery::meta($page)]);
        }

        // All types: merge trashed records, then filter/sort/paginate.
        $items = collect();
        foreach ($types as $slug => $cfg) {
            $records = $cfg['model']::onlyTrashed()->with($cfg['with'])->get();
            foreach ($records as $record) {
                $items->push($this->shape($slug, $record, $cfg['name']));
            }
        }

        if ($term !== '') {
            $needle = mb_strtolower($term);
            $items = $items->filter(function ($item) use ($needle) {
                return str_contains(mb_strtolower($item['name'] . ' ' . $item['type']), $needle);
            })->values();
        }

        $items = $items->sortByDesc('deleted_at')->values();
        $pageNumber = max(1, (int) $request->input('page', 1));
        $paged = $items->forPage($pageNumber, $size)->values();

        return response()->json([
            'data' => $paged,
            'meta' => [
                'page' => $pageNumber,
                'pageSize' => $size,
                'total' => $items->count(),
                'totalPages' => $size > 0 ? (int) ceil($items->count() / $size) : 1,
            ],
        ]);
    }

    public function restore(Request $request, string $type, int $id)
    {
        try {
            $model = $this->getModelByType($type);

            if (!$model) {
                return response()->json([
                    'error' => [
                        'code' => 'INVALID_TYPE',
                        'message' => 'Invalid item type'
                    ]
                ], 422);
            }

            $item = $model::withTrashed()->findOrFail($id);
            $item->restore();

            return response()->json([
                'success' => true,
                'message' => 'Item restored successfully',
                'data' => $item
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'error' => [
                    'code' => 'RESTORE_FAILED',
                    'message' => 'Failed to restore item: ' . $e->getMessage()
                ]
            ], 500);
        }
    }

    public function forceDelete(Request $request, string $type, int $id)
    {
        try {
            $model = $this->getModelByType($type);

            if (!$model) {
                return response()->json([
                    'error' => [
                        'code' => 'INVALID_TYPE',
                        'message' => 'Invalid item type'
                    ]
                ], 422);
            }

            $item = $model::withTrashed()->findOrFail($id);
            $item->forceDelete();

            return response()->json([
                'success' => true,
                'message' => 'Item permanently deleted'
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'error' => [
                    'code' => 'DELETE_FAILED',
                    'message' => 'Failed to delete item: ' . $e->getMessage()
                ]
            ], 500);
        }
    }

    public function statistics(Request $request)
    {
        $counts = [];
        $total = 0;
        foreach ($this->binTypes() as $slug => $cfg) {
            $count = $cfg['model']::onlyTrashed()->count();
            $counts[$slug] = $count;
            $total += $count;
        }
        $counts['total'] = $total;

        return response()->json(['data' => $counts]);
    }

    private function getModelByType(string $type)
    {
        $types = $this->binTypes();
        // Accept legacy singular slugs as well.
        $aliases = [
            'company' => 'companies',
            'contract' => 'contracts',
            'procurement_order' => 'orders',
            'user' => 'users',
            'vendor' => 'vendors',
            'office' => 'offices',
            'office_category' => 'office-categories',
            'inventory_item' => 'inventory-items',
            'inventory_location' => 'inventory-locations',
        ];
        $slug = $aliases[$type] ?? $type;

        return $types[$slug]['model'] ?? null;
    }
}
