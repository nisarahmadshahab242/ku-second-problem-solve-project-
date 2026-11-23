<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class M3Item extends Model
{
    use HasFactory;

    protected $table = 'm3_items';

    protected $fillable = [
        'm3_form_id',
        'line_no',
        'description',
        'type_code',
        'classification_code',
        'code',
        'quantity',
        'unit',
        'rent_per_unit',
        'total_rent_value',
    ];

    protected $casts = [
        'quantity' => 'decimal:3',
        'rent_per_unit' => 'decimal:2',
        'total_rent_value' => 'decimal:2',
    ];

    public function m3Form()
    {
        return $this->belongsTo(M3Form::class, 'm3_form_id');
    }
}
