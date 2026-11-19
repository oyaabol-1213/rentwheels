<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('vehicle_booking_inspections')) {
            return;
        }

        Schema::create('vehicle_booking_inspections', function (Blueprint $table) {
            $table->id();
            $table->integer('vehicle_booking_id');
            $table->string('stage', 20);
            $table->unsignedInteger('odometer_km');
            $table->string('fuel_level', 20);
            $table->text('condition_notes')->nullable();
            $table->boolean('keys_confirmed')->default(false);
            $table->boolean('customer_acknowledged')->default(false);
            $table->integer('recorded_by')->nullable();
            $table->timestamps();
            $table->unique(['vehicle_booking_id', 'stage']);
            $table->index(['stage', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vehicle_booking_inspections');
    }
};
