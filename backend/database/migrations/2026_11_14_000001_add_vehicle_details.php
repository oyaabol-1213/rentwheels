<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// 2026_11_14_000001_add_vehicle_details
return new class extends Migration
{
    // 2026_11_14_000001_add_vehicle_details
    public function up(): void
    {
        if (! Schema::hasColumn('vehicles', 'details')) {
            Schema::table('vehicles', function (Blueprint $table) {
                $table->text('details')->nullable();
            });
        }
    }

    // 2026_11_14_000001_add_vehicle_details
    public function down(): void
    {
        if (Schema::hasColumn('vehicles', 'details')) {
            Schema::table('vehicles', function (Blueprint $table) {
                $table->dropColumn('details');
            });
        }
    }
};
