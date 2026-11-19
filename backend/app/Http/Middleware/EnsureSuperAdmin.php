<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class EnsureSuperAdmin
{
    // Restrict system management actions to full Admin accounts, never Staff.
    public function handle(Request $request, Closure $next)
    {
        $admin = Auth::guard('admin')->user();
        if (! $admin || ! $admin->isAdmin()) {
            return response()->json(['message' => 'Admin access is required for this action.'], 403);
        }
        return $next($request);
    }
}
