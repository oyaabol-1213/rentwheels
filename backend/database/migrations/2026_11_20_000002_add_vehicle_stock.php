<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('vehicles')) {
            return;
        }

        if (Schema::hasColumn('vehicles', 'stock_count')) {
            return;
        }

        Schema::table('vehicles', function (Blueprint $table) {
            $table->unsignedInteger('stock_count')->default(4);
        });

        DB::table('vehicles')->where('status', 'Limited')->update(['stock_count' => 3]);
        DB::table('vehicles')->where('status', 'Unavailable')->update(['stock_count' => 0]);

        DB::table('vehicles')->whereRaw('LOWER(type) LIKE ?', ['%bike%'])->update(['stock_count' => 5]);
        DB::table('vehicles')->where(function ($query) {
            $query->whereRaw('LOWER(name) LIKE ?', ['%sniper%'])
                ->orWhereRaw('LOWER(name) LIKE ?', ['%raider%']);
        })->update(['stock_count' => 10]);
        DB::table('vehicles')->whereRaw('LOWER(name) LIKE ?', ['%mercedes%'])->whereRaw('LOWER(name) LIKE ?', ['%c-class%'])->update(['stock_count' => 3]);

        DB::table('vehicles')->where('stock_count', 0)->update(['status' => 'Unavailable']);
        DB::table('vehicles')->whereBetween('stock_count', [1, 3])->update(['status' => 'Limited']);
        DB::table('vehicles')->where('stock_count', '>', 3)->update(['status' => 'Available']);
    }

    public function down(): void
    {
        if (Schema::hasColumn('vehicles', 'stock_count')) {
            Schema::table('vehicles', function (Blueprint $table) {
                $table->dropColumn('stock_count');
            });
        }
    }
};
