<?php

namespace App\Http\Controllers;

use App\Models\Vehicle;
use App\Support\VehicleInventory;
use Carbon\Carbon;
use Illuminate\Http\Request;

class VehicleController extends Controller
{
    // Vehicles
    // Vehicles
    public function index()
    {
        return response()->json([
            'vehicles' => Vehicle::orderBy('id')->get(Vehicle::listingColumns()),
        ]);
    }

    // Vehicles
    public function availability(Request $request, Vehicle $vehicle)
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
        ]);

        $from = Carbon::parse($data['from'] ?? today())->toDateString();
        $to = Carbon::parse($data['to'] ?? today()->addMonths(12))->toDateString();
        if (Carbon::parse($from)->diffInDays(Carbon::parse($to)) > 366) {
            return response()->json(['message' => 'Availability can only be requested for a 12-month period.'], 422);
        }

        $bookings = VehicleInventory::overlappingRanges(
            $vehicle,
            Carbon::parse($from),
            Carbon::parse($to)
        );

        return response()->json([
            'booked_ranges' => $bookings->map(fn ($booking) => [
                'from' => Carbon::parse($booking->pickup_date)->toDateString(),
                'to' => Carbon::parse($booking->return_date)->toDateString(),
            ]),
            'stock_count' => $vehicle->stock_count,
        ]);
    }
}
