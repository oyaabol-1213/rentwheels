<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Schema;

// Vehicle
class Vehicle extends Model
{
    protected $table = 'vehicles';
    const UPDATED_AT = null;
    protected $fillable = ['name', 'type', 'category', 'price_per_day', 'status', 'stock_count', 'image', 'details'];

    public function getStockCountAttribute($value): int
    {
        return $value === null ? 1 : (int) $value;
    }

    public function getStatusAttribute($value): string
    {
        if (array_key_exists('stock_count', $this->attributes)) {
            return static::statusForStock((int) $this->attributes['stock_count']);
        }

        return $value;
    }

    public static function statusForStock(int $stockCount): string
    {
        if ($stockCount <= 0) {
            return 'Unavailable';
        }

        return $stockCount <= 3 ? 'Limited' : 'Available';
    }

    public static function listingColumns(): array
    {
        $columns = ['id', 'name', 'type', 'category', 'price_per_day', 'status'];

        if (Schema::hasColumn((new static)->getTable(), 'stock_count')) {
            $columns[] = 'stock_count';
        }

        if (Schema::hasColumn((new static)->getTable(), 'image')) {
            $columns[] = 'image';
        }

        if (Schema::hasColumn((new static)->getTable(), 'details')) {
            $columns[] = 'details';
        }

        return $columns;
    }

    public static function hasImageColumn(): bool
    {
        return Schema::hasColumn((new static)->getTable(), 'image');
    }
}
