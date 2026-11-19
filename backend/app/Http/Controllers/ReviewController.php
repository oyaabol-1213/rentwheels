<?php

namespace App\Http\Controllers;

use App\Models\Review;
use App\Support\Accounts;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class ReviewController extends Controller
{
    // Public review listing and customer-only review submission.
    // Return the newest reviews, capped to a safe page size.
    public function index(Request $request)
    {
        $limit = min(max((int) $request->query('limit', 6), 1), 50);

        return response()->json([
            'reviews' => Review::where('status', 'Approved')->orderByDesc('created_at')->orderByDesc('id')->limit($limit)
                ->get(['id', 'reviewer_name', 'rating', 'review_text', 'created_at'])
                ->map(function (Review $review) {
                    $parts = preg_split('/\s+/', trim($review->reviewer_name), -1, PREG_SPLIT_NO_EMPTY);
                    $last = count($parts) - 1;
                    $review->reviewer_name = collect($parts)->map(function ($part, $index) use ($last) {
                        $keepLast = $index === $last && strlen($part) > 1;
                        $visible = $index === 0 ? substr($part, 0, 1) : '';
                        if ($keepLast) {
                            $visible .= str_repeat('*', max(1, strlen($part) - strlen($visible) - 1)).substr($part, -1);
                        } else {
                            $visible .= str_repeat('*', max(1, strlen($part) - strlen($visible)));
                        }
                        return $visible;
                    })->implode(' ');

                    return $review;
                }),
        ]);
    }

    // Save a validated review under the signed-in customer's account.
    public function store(Request $request)
    {
        // reviews.user_id has a foreign key to users, so only customers can review.
        if (Accounts::isAdmin(Accounts::current())) {
            return response()->json(['message' => "Admin accounts can't write reviews."], 403);
        }

        $data = $request->validate([
            'rating' => ['required', 'integer', 'between:1,5'],
            'review_text' => ['required', 'string', 'max:2000'],
        ], ['required' => 'Please provide a rating and review.']);

        $user = Auth::guard('web')->user();
        Review::create([
            'user_id' => $user->id,
            'reviewer_name' => $user->name,
            'rating' => $data['rating'],
            'review_text' => trim($data['review_text']),
            'status' => 'Pending',
        ]);

        return response()->json(['message' => 'Review submitted for admin approval.'], 201);
    }
}
