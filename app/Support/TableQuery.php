<?php

namespace App\Support;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder as EloquentBuilder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Http\Request;

/**
 * Helpers for consistent server-side table operations:
 * searching, filtering, whitelisted sorting and pagination metadata.
 */
class TableQuery
{
    /**
     * Apply a whitelisted sort to the query.
     *
     * @param  array<int,string>  $allowed  Column names that may be sorted on.
     * @param  string  $default  Fallback column when none/invalid is given.
     * @param  string  $defaultDir  Fallback direction ('asc'|'desc').
     */
    public static function applySort(
        EloquentBuilder|QueryBuilder $query,
        Request $request,
        array $allowed,
        string $default = 'id',
        string $defaultDir = 'desc'
    ): void {
        $column = (string) $request->input('sortBy', $default);
        $direction = strtolower((string) $request->input('sortDir', $defaultDir));

        if (! in_array($column, $allowed, true)) {
            $column = $default;
        }
        if (! in_array($direction, ['asc', 'desc'], true)) {
            $direction = $defaultDir === 'asc' ? 'asc' : 'desc';
        }

        $query->orderBy($column, $direction);
    }

    /** Clamp the requested page size to a safe range. */
    public static function pageSize(Request $request, int $default = 25, int $max = 100): int
    {
        return min(max((int) $request->input('pageSize', $default), 1), $max);
    }

    /** Standard pagination metadata returned alongside table data. */
    public static function meta(LengthAwarePaginator $page): array
    {
        return [
            'page' => $page->currentPage(),
            'pageSize' => $page->perPage(),
            'total' => $page->total(),
            'totalPages' => $page->lastPage(),
        ];
    }
}
