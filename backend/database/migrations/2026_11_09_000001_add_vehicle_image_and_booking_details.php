<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// 2026_11_09_000001_add_vehicle_image_and_booking_details
// 2026_11_09_000001_add_vehicle_image_and_booking_details
return new class extends Migration
{
    public function up(): void
    {
        // 2026_11_09_000001_add_vehicle_image_and_booking_details
        Schema::table('vehicles', function (Blueprint $table) {
            if (! Schema::hasColumn('vehicles', 'image')) {
                $table->string('image', 255)->nullable();
            }
        });

        Schema::table('vehicle_bookings', function (Blueprint $table) {
            if (! Schema::hasColumn('vehicle_bookings', 'phone')) {
                $table->string('phone', 30)->nullable();
            }
            if (! Schema::hasColumn('vehicle_bookings', 'license_number')) {
                $table->string('license_number', 50)->nullable();
            }
            if (! Schema::hasColumn('vehicle_bookings', 'pickup_time')) {
                $table->string('pickup_time', 10)->nullable();
            }
            if (! Schema::hasColumn('vehicle_bookings', 'pickup_location')) {
                $table->string('pickup_location', 200)->nullable();
            }
            if (! Schema::hasColumn('vehicle_bookings', 'notes')) {
                $table->text('notes')->nullable();
            }
        });

        // 2026_11_09_000001_add_vehicle_image_and_booking_details
        Schema::table('tour_bookings', function (Blueprint $table) {
            if (! Schema::hasColumn('tour_bookings', 'pickup_location')) {
                $table->string('pickup_location', 200)->nullable();
            }
            if (! Schema::hasColumn('tour_bookings', 'pickup_time')) {
                $table->string('pickup_time', 10)->nullable();
            }
            if (! Schema::hasColumn('tour_bookings', 'emergency_contact')) {
                $table->string('emergency_contact', 150)->nullable();
            }
            if (! Schema::hasColumn('tour_bookings', 'emergency_phone')) {
                $table->string('emergency_phone', 30)->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('vehicles', function (Blueprint $table) {
            if (Schema::hasColumn('vehicles', 'image')) {
                $table->dropColumn('image');
            }
        });

        Schema::table('vehicle_bookings', function (Blueprint $table) {
            foreach (['phone', 'license_number', 'pickup_time', 'pickup_location', 'notes'] as $column) {
                if (Schema::hasColumn('vehicle_bookings', $column)) {
                    $table->dropColumn($column);
                }
            }
        });

        Schema::table('tour_bookings', function (Blueprint $table) {
            foreach (['pickup_location', 'pickup_time', 'emergency_contact', 'emergency_phone'] as $column) {
                if (Schema::hasColumn('tour_bookings', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};
