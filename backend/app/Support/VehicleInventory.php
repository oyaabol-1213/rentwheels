<?php

namespace App\Support;

use App\Models\Vehicle;
use App\Models\VehicleBooking;
use Carbon\Carbon;
use Illuminate\Support\Collection;

class VehicleInventory
{
    public static function overlappingRanges(Vehicle $vehicle, Carbon $from, Carbon $to, ?int $ignoreBookingId = null): Collection
    {
        $query = VehicleBooking::query()
            ->where(function ($query) use ($vehicle) {
                $query->where('vehicle_id', $vehicle->id)
                    ->orWhere(function ($legacy) use ($vehicle) {
                        $legacy->whereNull('vehicle_id')->where('vehicle_name', $vehicle->name);
                    });
            })
            ->where('status', '!=', 'Cancelled')
            ->where('pickup_date', '<=', $to->toDateString())
            ->where('return_date', '>=', $from->toDateString());

        if ($ignoreBookingId !== null) {
            $query->whereKeyNot($ignoreBookingId);
        }

        return $query->get(['pickup_date', 'return_date']);
    }

    public static function peakReservations(iterable $ranges, Carbon $from, Carbon $to): int
    {
        $fromDate = $from->toDateString();
        $toDate = $to->toDateString();
        $events = [];

        foreach ($ranges as $range) {
            $start = max(Carbon::parse($range->pickup_date)->toDateString(), $fromDate);
            $end = min(Carbon::parse($range->return_date)->toDateString(), $toDate);
            if ($start > $end) {
                continue;
            }

            $afterEnd = Carbon::parse($end)->addDay()->toDateString();
            $events[$start] = ($events[$start] ?? 0) + 1;
            $events[$afterEnd] = ($events[$afterEnd] ?? 0) - 1;
        }

        ksort($events);
        $current = 0;
        $peak = 0;
        foreach ($events as $change) {
            $current += $change;
            $peak = max($peak, $current);
        }

        return $peak;
    }
}
