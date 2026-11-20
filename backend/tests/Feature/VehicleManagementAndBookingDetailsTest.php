<?php

namespace Tests\Feature;

use App\Models\AdminAccount;
use App\Models\BookingPayment;
use App\Models\BookingPaymentEvent;
use App\Models\Review;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehicleBooking;
use Carbon\Carbon;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class VehicleManagementAndBookingDetailsTest extends TestCase
{
    private static $managementMigration;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['vehicle_booking_inspections', 'booking_payment_events', 'booking_payments', 'admin_audit_logs', 'reviews', 'vehicle_bookings', 'tour_bookings', 'vehicles', 'admin_accounts', 'users'] as $table) {
            Schema::dropIfExists($table);
        }

        Schema::create('users', function (Blueprint $table) {
            $table->increments('id');
            $table->string('name');
            $table->string('email');
            $table->string('password');
            $table->string('phone')->nullable();
            $table->string('profile_image')->nullable();
            // Vehicle Management Test
            $table->timestamp('email_verified_at')->nullable()->useCurrent();
            $table->timestamp('created_at')->nullable();
        });

        Schema::create('admin_accounts', function (Blueprint $table) {
            $table->increments('id');
            $table->string('name');
            $table->string('email');
            $table->string('password');
            $table->string('phone')->nullable();
            $table->string('profile_image')->nullable();
            $table->string('role')->default('admin');
            $table->timestamp('created_at')->nullable();
        });

        Schema::create('vehicles', function (Blueprint $table) {
            $table->increments('id');
            $table->string('name');
            $table->string('type');
            $table->string('category');
            $table->string('price_per_day');
            $table->string('status');
            $table->string('image')->nullable();
            $table->text('details')->nullable();
            $table->timestamp('created_at')->nullable();
        });

        Schema::create('vehicle_bookings', function (Blueprint $table) {
            $table->increments('id');
            $table->integer('user_id');
            $table->integer('vehicle_id')->nullable();
            $table->string('customer_name');
            $table->string('vehicle_name');
            $table->string('vehicle_price');
            $table->date('pickup_date');
            $table->date('return_date');
            $table->integer('rental_days');
            $table->string('total_price');
            $table->string('status')->default('Pending');
            $table->text('add_ons')->nullable();
            $table->string('addon_total')->default('Php 0.00');
            $table->string('phone')->nullable();
            $table->string('license_number')->nullable();
            $table->string('pickup_time')->nullable();
            $table->string('pickup_location')->nullable();
            $table->text('notes')->nullable();
            $table->timestamp('created_at')->nullable();
        });

        Schema::create('tour_bookings', function (Blueprint $table) {
            $table->increments('id');
            $table->integer('user_id')->nullable();
            $table->string('full_name');
            $table->string('phone');
            $table->date('tour_date');
            $table->string('guests');
            $table->string('route_name');
            $table->text('notes')->nullable();
            $table->string('status')->default('Pending');
            $table->text('add_ons')->nullable();
            $table->string('addon_total')->default('Php 0.00');
            $table->string('total_price')->default('Php 0.00');
            $table->string('pickup_location')->nullable();
            $table->string('pickup_time')->nullable();
            $table->string('emergency_contact')->nullable();
            $table->string('emergency_phone')->nullable();
            $table->timestamp('created_at')->nullable();
        });

        Schema::create('reviews', function (Blueprint $table) {
            $table->increments('id');
            $table->integer('user_id');
            $table->string('reviewer_name');
            $table->integer('rating');
            $table->text('review_text');
            $table->timestamp('created_at')->nullable();
        });

        self::$managementMigration ??= require database_path('migrations/2026_11_17_000001_add_admin_management_features.php');
        self::$managementMigration->up();
        $repairSchemaMigration = require database_path('migrations/2026_11_18_000001_repair_review_and_booking_schema.php');
        $repairSchemaMigration->up();
        $paymentsMigration = require database_path('migrations/2026_11_18_000002_create_manual_booking_payments.php');
        $paymentsMigration->up();
        $inspectionMigration = require database_path('migrations/2026_11_20_000001_create_vehicle_booking_inspections.php');
        $inspectionMigration->up();
        $stockMigration = require database_path('migrations/2026_11_20_000002_add_vehicle_stock.php');
        $stockMigration->up();
    }

    protected function tearDown(): void
    {
        // Vehicle Management Test
        foreach (Vehicle::whereNotNull('image')->pluck('image') as $image) {
            File::delete(public_path($image));
        }
        parent::tearDown();
    }

    // Vehicle Management Test
    private function fakePhoto(string $name): UploadedFile
    {
        $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');
        return UploadedFile::fake()->createWithContent($name, $png);
    }

    private function superAdmin(): AdminAccount
    {
        return AdminAccount::create([
            'name' => 'Super Admin',
            'email' => 'super@example.test',
            'password' => 'password',
            'role' => 'super_admin',
        ]);
    }

    private function customer(): User
    {
        $user = User::create([
            'name' => 'Test Customer',
            'email' => 'customer@example.test',
            'password' => 'password',
        ]);
        $user->forceFill(['email_verified_at' => now()])->save();

        return $user;
    }

    private function car(string $status = 'Available'): Vehicle
    {
        return Vehicle::create([
            'name' => 'Test Car', 'type' => 'Car', 'category' => 'Test',
            'price_per_day' => 'Php 1,000.00', 'status' => $status,
            'stock_count' => match ($status) {
                'Unavailable' => 0,
                'Limited' => 3,
                default => 4,
            },
        ]);
    }

    private function rentalPayload(Vehicle $vehicle, array $overrides = []): array
    {
        return array_merge([
            'customer_name' => 'Test Customer',
            'vehicle_id' => $vehicle->id,
            'pickup_date' => Carbon::tomorrow()->toDateString(),
            'return_date' => Carbon::tomorrow()->addDay()->toDateString(),
            'phone' => '0912 345 6789',
            'license_number' => 'n01-23-456789',
            'pickup_time' => '09:30',
            'pickup_location' => 'Legazpi Airport',
            'notes' => 'Need a child seat.',
            'payment_method' => 'GCash',
            'agreed_to_policies' => '1',
        ], $overrides);
    }

    // Vehicle Management Test

    public function test_super_admin_can_add_a_vehicle_with_a_photo(): void
    {
        $this->actingAs($this->superAdmin(), 'admin')
            ->post('/api/admin/vehicles', [
                'name' => 'Toyota Vios',
                'type' => 'Car',
                'category' => 'Sedan',
                'price_per_day' => '2400',
                'status' => 'Limited',
                'stock_count' => 3,
                'image' => $this->fakePhoto('vios.png'),
            ], ['Accept' => 'application/json'])
            ->assertCreated();

        $vehicle = Vehicle::first();
        $this->assertSame('Php 2,400.00', $vehicle->price_per_day);
        $this->assertSame('Limited', $vehicle->status);
        $this->assertStringStartsWith('uploads/vehicles/', $vehicle->image);
        $this->assertFileExists(public_path($vehicle->image));
    }

    public function test_vehicle_can_be_added_without_a_photo(): void
    {
        $this->actingAs($this->superAdmin(), 'admin')
            ->postJson('/api/admin/vehicles', [
                'name' => 'Yamaha Sniper', 'type' => 'Bike', 'category' => 'Bikes', 'price_per_day' => 'Php 900.00',
                'details' => '2 seats | Gasoline, 150cc, 6-Speed, Underbone',
                'stock_count' => 10,
            ])->assertCreated();

        $this->assertNull(Vehicle::first()->image);
        $this->assertSame('Available', Vehicle::first()->status);
        $this->assertSame(10, Vehicle::first()->stock_count);
        $this->assertSame('2 seats | Gasoline, 150cc, 6-Speed, Underbone', Vehicle::first()->details);
        $this->getJson('/api/vehicles')
            ->assertOk()
            ->assertJsonPath('vehicles.0.stock_count', 10)
            ->assertJsonPath('vehicles.0.details', '2 seats | Gasoline, 150cc, 6-Speed, Underbone');
    }

    public function test_non_image_files_are_rejected(): void
    {
        $this->actingAs($this->superAdmin(), 'admin')
            ->post('/api/admin/vehicles', [
                'name' => 'Bad File', 'type' => 'Car', 'category' => 'Test', 'price_per_day' => '1000',
                'image' => UploadedFile::fake()->create('virus.pdf', 100, 'application/pdf'),
            ], ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.image.0', 'Please upload a JPG, PNG, or WEBP photo.');

        $this->assertSame(0, Vehicle::count());
    }

    public function test_deleting_a_vehicle_removes_its_photo_file(): void
    {
        $admin = $this->superAdmin();
        $this->actingAs($admin, 'admin')->post('/api/admin/vehicles', [
            'name' => 'Temp', 'type' => 'Car', 'category' => 'Test', 'price_per_day' => '1000',
            'image' => $this->fakePhoto('temp.png'),
        ], ['Accept' => 'application/json'])->assertCreated();

        $vehicle = Vehicle::first();
        $path = public_path($vehicle->image);
        $this->assertFileExists($path);

        $this->deleteJson('/api/admin/vehicles/' . $vehicle->id)->assertOk();
        $this->assertFileDoesNotExist($path);
    }

    // Vehicle Management Test

    public function test_super_admin_can_set_vehicle_status(): void
    {
        $vehicle = $this->car();
        $this->actingAs($this->superAdmin(), 'admin');

        foreach (['Limited', 'Unavailable', 'Available'] as $status) {
            $this->patchJson('/api/admin/vehicles/' . $vehicle->id . '/status', ['status' => $status])->assertOk();
            $this->assertSame($status, $vehicle->fresh()->status);
        }
    }

    public function test_super_admin_can_update_stock_and_status_is_derived(): void
    {
        $vehicle = $this->car();

        $this->actingAs($this->superAdmin(), 'admin')
            ->patchJson('/api/admin/vehicles/'.$vehicle->id.'/stock', ['stock_count' => 3])
            ->assertOk()
            ->assertJsonPath('stock_count', 3)
            ->assertJsonPath('status', 'Limited');

        $this->assertSame(3, $vehicle->fresh()->stock_count);
        $this->assertSame('Limited', $vehicle->fresh()->status);

        $this->patchJson('/api/admin/vehicles/'.$vehicle->id.'/stock', ['stock_count' => 0])
            ->assertOk()
            ->assertJsonPath('status', 'Unavailable');

        $this->assertSame(0, $vehicle->fresh()->stock_count);
        $this->assertSame('Unavailable', $vehicle->fresh()->status);
    }

    public function test_invalid_status_is_rejected_and_normal_admin_is_blocked(): void
    {
        $vehicle = $this->car();

        $this->actingAs($this->superAdmin(), 'admin')
            ->patchJson('/api/admin/vehicles/' . $vehicle->id . '/status', ['status' => 'Broken'])
            ->assertUnprocessable();

        $staff = AdminAccount::create(['name' => 'Staff', 'email' => 'staff@example.test', 'password' => 'password', 'role' => 'staff']);
        $this->actingAs($staff, 'admin')
            ->patchJson('/api/admin/vehicles/' . $vehicle->id . '/status', ['status' => 'Limited'])
            ->assertForbidden();

        $this->assertSame('Available', $vehicle->fresh()->status);
    }

    public function test_unavailable_vehicle_cannot_be_booked_but_limited_can(): void
    {
        $customer = $this->customer();

        $unavailable = $this->car('Unavailable');
        $this->actingAs($customer, 'web')
            ->postJson('/api/vehicle-bookings', $this->rentalPayload($unavailable))
            ->assertUnprocessable()
            ->assertJsonPath('message', 'This vehicle is currently unavailable.');

        $limited = Vehicle::create(['name' => 'Limited Car', 'type' => 'Car', 'category' => 'Test', 'price_per_day' => 'Php 1,000.00', 'status' => 'Limited', 'stock_count' => 3]);
        $this->postJson('/api/vehicle-bookings', $this->rentalPayload($limited))->assertCreated();
    }

    // Vehicle Management Test

    public function test_rental_booking_saves_the_extra_details(): void
    {
        $vehicle = $this->car();

        $this->actingAs($this->customer(), 'web')
            ->postJson('/api/vehicle-bookings', $this->rentalPayload($vehicle))
            ->assertCreated()
            ->assertJsonPath('booking.phone', '09123456789')
            ->assertJsonPath('booking.license_number', 'N01-23-456789')
            ->assertJsonPath('booking.pickup_time', '09:30')
            ->assertJsonPath('booking.pickup_location', 'Legazpi Airport')
            ->assertJsonPath('booking.total_price', 'Php 2,000.00');
    }

    public function test_vehicle_payment_leaves_vehicle_photo_fallback_to_the_frontend_catalog(): void
    {
        $customer = $this->customer();
        $response = $this->actingAs($customer, 'web')
            ->postJson('/api/vehicle-bookings', $this->rentalPayload(Vehicle::create([
                'name' => 'Kawasaki Ninja 400',
                'type' => 'Bike',
                'category' => 'Featured',
                'price_per_day' => 'Php 1,700.00',
                'status' => 'Available',
            ])))
            ->assertCreated();

        $this->getJson('/api/payments/'.$response->json('payment.id'))
            ->assertOk()
            ->assertJsonPath('booking.item', 'Kawasaki Ninja 400')
            ->assertJsonPath('booking.image', null);
    }

    public function test_rental_booking_requires_contact_license_and_pickup_details(): void
    {
        $vehicle = $this->car();
        $this->actingAs($this->customer(), 'web');

        foreach (['phone', 'license_number', 'pickup_time', 'pickup_location'] as $field) {
            $payload = $this->rentalPayload($vehicle);
            unset($payload[$field]);
            $this->postJson('/api/vehicle-bookings', $payload)->assertUnprocessable()->assertJsonValidationErrors([$field]);
        }
    }

    public function test_rental_booking_rejects_a_bad_phone_number(): void
    {
        $this->actingAs($this->customer(), 'web')
            ->postJson('/api/vehicle-bookings', $this->rentalPayload($this->car(), ['phone' => '12345']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['phone']);
    }

    public function test_vehicle_booking_keeps_license_and_payment_uploads_private_for_admin_review(): void
    {
        Storage::fake('local');
        $customer = $this->customer();
        $vehicle = $this->car();

        $this->actingAs($customer, 'web')
            ->post('/api/vehicle-bookings', $this->rentalPayload($vehicle) + [
                'license_photo' => $this->fakePhoto('license.png'),
                'payment_proof' => $this->fakePhoto('payment.png'),
            ], ['Accept' => 'application/json'])
            ->assertCreated();

        $booking = VehicleBooking::firstOrFail();
        Storage::disk('local')->assertExists($booking->license_image_path);
        Storage::disk('local')->assertExists($booking->payment_proof_path);
        $this->assertSame('Submitted', $booking->payment_status);
        $this->assertDatabaseHas('admin_audit_logs', ['action' => 'payment_proof_submitted']);
        $this->patchJson('/api/vehicle-bookings/'.$booking->id.'/cancel')->assertUnprocessable();

        $staff = AdminAccount::create([
            'name' => 'Staff',
            'email' => 'receipt-staff@example.test',
            'password' => 'password',
            'role' => 'staff',
        ]);
        $this->actingAs($staff, 'admin')
            ->get('/api/admin/bookings/vehicle/'.$booking->id.'/payment-proof')
            ->assertForbidden();
        $this->getJson('/api/admin/bookings/vehicle/'.$booking->id.'/license')->assertForbidden();
        $this->actingAs($this->superAdmin(), 'admin')
            ->patchJson('/api/admin/bookings/vehicle/'.$booking->id.'/payment-status', ['status' => 'Verified'])
            ->assertOk();
        $this->assertSame('Verified', $booking->fresh()->payment_status);
        $this->get('/api/admin/bookings/vehicle/'.$booking->id.'/license')
            ->assertOk()
            ->assertHeader('content-type', 'image/png')
            ->assertHeader('content-disposition', 'inline');
        $this->get('/api/admin/bookings/vehicle/'.$booking->id.'/payment-proof')
            ->assertOk();
    }

    public function test_cancelling_unpaid_vehicle_booking_closes_payment_and_blocks_later_receipt_submission(): void
    {
        Storage::fake('local');
        $customer = $this->customer();
        $this->actingAs($customer, 'web');
        $response = $this->postJson('/api/vehicle-bookings', $this->rentalPayload($this->car()))->assertCreated();
        $bookingId = $response->json('booking.id');
        $paymentId = $response->json('payment.id');

        $this->patchJson('/api/vehicle-bookings/'.$bookingId.'/cancel')
            ->assertOk()
            ->assertJsonPath('message', 'Booking and unpaid payment transaction cancelled.');

        $this->assertDatabaseHas('vehicle_bookings', [
            'id' => $bookingId,
            'status' => 'Cancelled',
            'payment_status' => 'Cancelled',
        ]);
        $this->assertDatabaseHas('booking_payments', ['id' => $paymentId, 'status' => 'Cancelled']);
        $this->assertDatabaseHas('booking_payment_events', [
            'booking_payment_id' => $paymentId,
            'action' => 'cancelled',
            'actor_type' => 'customer',
            'actor_id' => $customer->id,
        ]);
        $this->getJson('/api/payments/'.$paymentId)
            ->assertOk()
            ->assertJsonPath('booking.status', 'Cancelled')
            ->assertJsonPath('payment.status', 'Cancelled');
        $this->post('/api/payments/'.$paymentId.'/receipt', [
            'gcash_reference' => 'GCASH12345',
            'amount_paid' => $response->json('payment.deposit_amount'),
            'receipt' => $this->fakePhoto('late-receipt.png'),
        ], ['Accept' => 'application/json'])->assertStatus(409);
    }

    public function test_customer_cannot_cancel_while_deposit_is_paid_or_receipt_is_pending(): void
    {
        $customer = $this->customer();
        $this->actingAs($customer, 'web');
        $response = $this->postJson('/api/vehicle-bookings', $this->rentalPayload($this->car()))->assertCreated();
        $bookingId = $response->json('booking.id');
        $payment = BookingPayment::findOrFail($response->json('payment.id'));
        $deposit = (float) $payment->deposit_amount;

        $payment->status = 'Submitted';
        $payment->submitted_amount = $deposit;
        $payment->save();
        $this->patchJson('/api/vehicle-bookings/'.$bookingId.'/cancel')->assertUnprocessable();

        $payment->status = 'Verified';
        $payment->amount_paid = $deposit;
        $payment->amount_due = (float) $payment->total_amount - $deposit;
        $payment->save();
        $this->patchJson('/api/vehicle-bookings/'.$bookingId.'/cancel')->assertUnprocessable();

        $this->assertDatabaseHas('vehicle_bookings', ['id' => $bookingId, 'status' => 'Pending']);
        $this->assertDatabaseHas('booking_payments', ['id' => $payment->id, 'status' => 'Verified']);
    }

    public function test_staff_records_vehicle_handover_and_return_and_license_access_is_audited(): void
    {
        Storage::fake('local');
        $customer = $this->customer();
        $vehicle = $this->car();
        $licensePath = 'bookings/licenses/inspection-test.png';
        Storage::disk('local')->put($licensePath, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='));
        $today = today()->toDateString();
        $booking = VehicleBooking::create([
            'user_id' => $customer->id,
            'vehicle_id' => $vehicle->id,
            'customer_name' => $customer->name,
            'vehicle_name' => $vehicle->name,
            'vehicle_price' => $vehicle->price_per_day,
            'pickup_date' => $today,
            'return_date' => $today,
            'rental_days' => 1,
            'total_price' => 'Php 1,000.00',
            'status' => 'Confirmed',
            'license_image_path' => $licensePath,
        ]);
        $staff = AdminAccount::create([
            'name' => 'Store Staff',
            'email' => 'store-staff@example.test',
            'password' => 'password',
            'role' => 'staff',
        ]);

        $this->actingAs($staff, 'admin')
            ->get('/api/admin/bookings/vehicle/'.$booking->id.'/license')
            ->assertOk()
            ->assertHeader('content-disposition', 'inline');
        $this->assertDatabaseHas('admin_audit_logs', [
            'actor_type' => 'staff',
            'action' => 'license_id_viewed',
            'entity_id' => (string) $booking->id,
        ]);
        $this->patchJson('/api/admin/vehicle-bookings/'.$booking->id.'/status', ['status' => 'Completed'])
            ->assertUnprocessable();

        $this->postJson('/api/admin/vehicle-bookings/'.$booking->id.'/inspection', [
            'stage' => 'pickup',
            'odometer_km' => 1200,
            'fuel_level' => 'Full',
            'keys_confirmed' => true,
            'customer_acknowledged' => true,
        ])->assertOk()->assertJsonPath('inspection.stage', 'pickup');

        $this->postJson('/api/admin/vehicle-bookings/'.$booking->id.'/inspection', [
            'stage' => 'return',
            'odometer_km' => 1100,
            'fuel_level' => '1/2',
            'keys_confirmed' => true,
            'customer_acknowledged' => true,
        ])->assertUnprocessable();

        $this->postJson('/api/admin/vehicle-bookings/'.$booking->id.'/inspection', [
            'stage' => 'return',
            'odometer_km' => 1250,
            'fuel_level' => '3/4',
            'condition_notes' => 'Returned in good condition.',
            'keys_confirmed' => true,
            'customer_acknowledged' => true,
        ])->assertOk()->assertJsonPath('booking_status', 'Completed');

        $this->assertDatabaseHas('vehicle_booking_inspections', [
            'vehicle_booking_id' => $booking->id,
            'stage' => 'return',
            'odometer_km' => 1250,
            'recorded_by' => $staff->id,
        ]);
        $this->assertSame('Completed', $booking->fresh()->status);
    }

    public function test_staff_cash_report_remains_unpaid_until_admin_reconciles_it(): void
    {
        $customer = $this->customer();
        $response = $this->actingAs($customer, 'web')
            ->postJson('/api/vehicle-bookings', $this->rentalPayload($this->car()))
            ->assertCreated();
        $paymentId = $response->json('payment.id');
        $deposit = (float) $response->json('payment.deposit_amount');
        $staff = AdminAccount::create([
            'name' => 'Cashier',
            'email' => 'cashier@example.test',
            'password' => 'password',
            'role' => 'staff',
        ]);

        $this->actingAs($staff, 'admin')
            ->postJson('/api/admin/payments/'.$paymentId.'/cash-report', ['amount_received' => $deposit - 1])
            ->assertUnprocessable();
        $this->postJson('/api/admin/payments/'.$paymentId.'/cash-report', ['amount_received' => $deposit])
            ->assertOk()
            ->assertJsonPath('payment.status', 'Submitted')
            ->assertJsonPath('payment.payment_method', 'Cash');

        $this->patchJson('/api/admin/payments/'.$paymentId.'/verify')->assertForbidden();

        $admin = $this->superAdmin();
        $verified = $this->actingAs($admin, 'admin')
            ->patchJson('/api/admin/payments/'.$paymentId.'/verify')
            ->assertOk()
            ->assertJsonPath('payment.status', 'Verified')
            ->assertJsonPath('payment.payment_method', 'GCash');
        $this->assertEquals($deposit, (float) $verified->json('payment.amount_paid'));

        $this->assertDatabaseHas('booking_payment_events', [
            'booking_payment_id' => $paymentId,
            'action' => 'cash_reported',
            'actor_type' => 'staff',
            'actor_id' => $staff->id,
        ]);
        $this->assertDatabaseHas('admin_audit_logs', [
            'actor_type' => 'staff',
            'action' => 'cash_payment_reported',
        ]);
    }

    public function test_customer_cannot_delete_accounts_but_admin_can(): void
    {
        $customer = $this->customer();
        $anotherCustomer = User::create(['name' => 'Another', 'email' => 'another@example.test', 'password' => 'password']);

        $this->actingAs($customer, 'web')
            ->deleteJson('/api/admin/users/'.$anotherCustomer->id)
            ->assertForbidden();
        $this->assertDatabaseHas('users', ['id' => $anotherCustomer->id]);

        $this->actingAs($this->superAdmin(), 'admin')
            ->deleteJson('/api/admin/users/'.$anotherCustomer->id)
            ->assertOk();
        $this->assertDatabaseMissing('users', ['id' => $anotherCustomer->id]);
    }

    public function test_account_deletion_preserves_booking_and_review_history_without_private_id_files(): void
    {
        Storage::fake('local');
        $customer = $this->customer();
        $vehicle = $this->car();
        $licensePath = 'bookings/licenses/retained.png';
        Storage::disk('local')->put($licensePath, 'private license image');

        $booking = VehicleBooking::create([
            'user_id' => $customer->id,
            'vehicle_id' => $vehicle->id,
            'customer_name' => $customer->name,
            'vehicle_name' => $vehicle->name,
            'vehicle_price' => $vehicle->price_per_day,
            'pickup_date' => Carbon::tomorrow()->toDateString(),
            'return_date' => Carbon::tomorrow()->addDay()->toDateString(),
            'rental_days' => 2,
            'total_price' => 'Php 2,000.00',
            'license_image_path' => $licensePath,
        ]);
        $review = Review::create([
            'user_id' => $customer->id,
            'reviewer_name' => $customer->name,
            'rating' => 5,
            'review_text' => 'Good service.',
            'status' => 'Approved',
        ]);

        $this->actingAs($this->superAdmin(), 'admin')
            ->deleteJson('/api/admin/users/'.$customer->id)
            ->assertOk();

        $this->assertDatabaseHas('vehicle_bookings', ['id' => $booking->id, 'user_id' => null, 'license_image_path' => null]);
        $this->assertDatabaseHas('reviews', ['id' => $review->id, 'user_id' => null, 'reviewer_name' => 'Deleted customer']);
        Storage::disk('local')->assertMissing($licensePath);
    }

    public function test_reviews_are_hidden_until_approved_and_public_names_are_masked(): void
    {
        $customer = $this->customer();
        $customer->forceFill(['name' => 'Ian Sabas'])->save();
        $review = Review::create([
            'user_id' => $customer->id,
            'reviewer_name' => $customer->name,
            'rating' => 5,
            'review_text' => 'Great service.',
            'status' => 'Pending',
        ]);

        $this->getJson('/api/reviews')->assertOk()->assertJsonCount(0, 'reviews');
        $this->actingAs($this->superAdmin(), 'admin')
            ->patchJson('/api/admin/reviews/'.$review->id.'/status', ['status' => 'Approved'])
            ->assertOk();

        $this->getJson('/api/reviews')
            ->assertOk()
            ->assertJsonPath('reviews.0.reviewer_name', 'I** ****s');
        $this->assertDatabaseHas('admin_audit_logs', ['action' => 'review_status_changed']);
    }

    // Vehicle Management Test

    private function tourVan(): Vehicle
    {
        return Vehicle::create([
            'name' => 'Tourist Van with Driver', 'type' => 'Tour Van', 'category' => 'Bicol Tours',
            'price_per_day' => 'PHP 5,800', 'status' => 'Available',
            'stock_count' => 1,
        ]);
    }

    private function tourPayload(array $overrides = []): array
    {
        return array_merge([
            'full_name' => 'Tour Guest',
            'phone' => '09123456789',
            'tour_date' => Carbon::tomorrow()->toDateString(),
            'guests' => '5-8 guests',
            'route_name' => 'Mayon Highlights Loop',
            'pickup_location' => 'Hotel in Legazpi',
            'pickup_time' => '07:00',
            'emergency_contact' => 'Maria Guest',
            'emergency_phone' => '0917 123 4567',
            'payment_method' => 'GCash',
            'agreed_to_policies' => '1',
        ], $overrides);
    }

    public function test_booking_requires_a_supported_payment_method_and_policy_agreement(): void
    {
        $customer = $this->customer();
        $payload = $this->rentalPayload($this->car(), [
            'payment_method' => 'Bank Transfer',
            'agreed_to_policies' => '0',
        ]);

        $this->actingAs($customer, 'web')
            ->postJson('/api/vehicle-bookings', $payload)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['payment_method', 'agreed_to_policies']);
    }

    public function test_role_migration_preserves_full_admin_and_normalizes_unknown_roles_to_staff(): void
    {
        $legacy = AdminAccount::create(['name' => 'Legacy Admin', 'email' => 'legacy@example.test', 'password' => 'password', 'role' => 'super_admin']);
        $unknown = AdminAccount::create(['name' => 'Unknown Role', 'email' => 'unknown@example.test', 'password' => 'password', 'role' => 'manager']);

        $rolesMigration = require database_path('migrations/2026_11_18_000003_normalize_admin_staff_roles.php');
        $rolesMigration->up();

        $this->assertSame('admin', $legacy->fresh()->role);
        $this->assertSame('staff', $unknown->fresh()->role);
    }

    public function test_tour_booking_requires_an_account_and_customer_can_submit_payment_receipt(): void
    {
        Storage::fake('local');
        $this->tourVan();

        $this->postJson('/api/tour-bookings', $this->tourPayload())->assertUnauthorized();

        $customer = $this->customer();
        $bookingResponse = $this->actingAs($customer, 'web')
            ->postJson('/api/tour-bookings', $this->tourPayload())
            ->assertCreated();
        $paymentId = $bookingResponse->json('payment.id');
        $this->assertNull($bookingResponse->json('payment.access_token'));
        $this->assertEquals($customer->id, $bookingResponse->json('booking.user_id'));
        $this->assertEquals(3100, (float) $bookingResponse->json('payment.deposit_amount'));

        $this->getJson("/api/payments/{$paymentId}")->assertOk();

        $this->post('/api/payments/'.$paymentId.'/receipt', [
            'gcash_reference' => 'GCASH12345',
            'amount_paid' => '3100.00',
            'receipt' => $this->fakePhoto('receipt.png'),
        ], ['Accept' => 'application/json'])->assertOk()
            ->assertJsonPath('payment.status', 'Submitted');

        $payment = \App\Models\BookingPayment::findOrFail($paymentId);
        Storage::disk('local')->assertExists($payment->receipt_path);
        $staff = AdminAccount::create([
            'name' => 'Receipt Staff',
            'email' => 'payment-receipt-staff@example.test',
            'password' => 'password',
            'role' => 'staff',
        ]);
        $this->actingAs($staff, 'admin')
            ->get('/api/admin/payments/'.$paymentId.'/receipt')
            ->assertForbidden();

        $this->actingAs($this->superAdmin(), 'admin')
            ->get('/api/admin/payments/'.$paymentId.'/receipt')
            ->assertOk()
            ->assertHeader('content-type', 'image/png')
            ->assertHeader('content-disposition', 'inline');

        $this->actingAs($this->superAdmin(), 'admin')
            ->patchJson('/api/admin/payments/'.$paymentId.'/verify')
            ->assertOk()
            ->assertJsonPath('payment.status', 'Verified');
        \Illuminate\Support\Facades\Auth::guard('admin')->logout();

        $payment = \App\Models\BookingPayment::findOrFail($paymentId);
        $remaining = (float) $payment->amount_due;
        $this->post('/api/payments/'.$paymentId.'/receipt', [
            'gcash_reference' => 'GCASH67890',
            'amount_paid' => $payment->total_amount,
            'receipt' => $this->fakePhoto('full-amount-receipt.png'),
        ], ['Accept' => 'application/json'])->assertUnprocessable();
        $remainingResponse = $this->post('/api/payments/'.$paymentId.'/receipt', [
            'gcash_reference' => 'GCASH67890',
            'amount_paid' => $remaining,
            'receipt' => $this->fakePhoto('remaining-balance-receipt.png'),
        ], ['Accept' => 'application/json'])->assertOk();
        $this->assertEquals($remaining, (float) $remainingResponse->json('payment.amount_due'));
    }

    public function test_customer_can_submit_full_booking_total_instead_of_deposit(): void
    {
        Storage::fake('local');
        $customer = $this->customer();
        $bookingResponse = $this->actingAs($customer, 'web')
            ->postJson('/api/vehicle-bookings', $this->rentalPayload($this->car()))
            ->assertCreated();
        $paymentId = $bookingResponse->json('payment.id');
        $payment = \App\Models\BookingPayment::findOrFail($paymentId);
        $total = (float) $payment->total_amount;

        $this->post('/api/payments/'.$paymentId.'/receipt', [
            'gcash_reference' => 'GCASHFULL1',
            'amount_paid' => $total - 1,
            'receipt' => $this->fakePhoto('invalid-partial-receipt.png'),
        ], ['Accept' => 'application/json'])->assertUnprocessable();
        $submitted = $this->post('/api/payments/'.$paymentId.'/receipt', [
            'gcash_reference' => 'GCASHFULL1',
            'amount_paid' => $total,
            'receipt' => $this->fakePhoto('full-payment-receipt.png'),
        ], ['Accept' => 'application/json'])->assertOk()
            ->assertJsonPath('payment.status', 'Submitted');
        $this->assertEquals($total, (float) $submitted->json('payment.amount_due'));
        $this->getJson('/api/me')
            ->assertOk()
            ->assertJsonPath('user.id', $customer->id);

        $verified = $this->actingAs($this->superAdmin(), 'admin')
            ->patchJson('/api/admin/payments/'.$paymentId.'/verify')
            ->assertOk();
        $this->assertEquals($total, (float) $verified->json('payment.amount_paid'));
        $this->assertEquals(0, (float) $verified->json('payment.remaining_balance'));
    }

    public function test_staff_can_report_full_booking_total_as_cash_payment(): void
    {
        $customer = $this->customer();
        $bookingResponse = $this->actingAs($customer, 'web')
            ->postJson('/api/vehicle-bookings', $this->rentalPayload($this->car()))
            ->assertCreated();
        $paymentId = $bookingResponse->json('payment.id');
        $payment = \App\Models\BookingPayment::findOrFail($paymentId);
        $staff = AdminAccount::create([
            'name' => 'Cashier',
            'email' => 'full-payment-cashier@example.test',
            'password' => 'password',
            'role' => 'staff',
        ]);

        $reported = $this->actingAs($staff, 'admin')
            ->postJson('/api/admin/payments/'.$paymentId.'/cash-report', [
                'amount_received' => $payment->total_amount,
            ])
            ->assertOk()
            ->assertJsonPath('payment.status', 'Submitted');
        $this->assertEquals((float) $payment->total_amount, (float) $reported->json('payment.amount_due'));
    }

    public function test_tour_booking_saves_pickup_and_emergency_details(): void
    {
        $this->tourVan();

        $this->actingAs($this->customer(), 'web')
            ->postJson('/api/tour-bookings', $this->tourPayload())
            ->assertCreated()
            ->assertJsonPath('booking.pickup_location', 'Hotel in Legazpi')
            ->assertJsonPath('booking.pickup_time', '07:00')
            ->assertJsonPath('booking.emergency_contact', 'Maria Guest')
            ->assertJsonPath('booking.emergency_phone', '09171234567');
    }

    public function test_tour_booking_requires_pickup_details_but_emergency_contact_is_optional(): void
    {
        $this->tourVan();
        $customer = $this->customer();

        $payload = $this->tourPayload();
        unset($payload['pickup_location'], $payload['pickup_time']);
        $this->actingAs($customer, 'web')->postJson('/api/tour-bookings', $payload)->assertUnprocessable()->assertJsonValidationErrors(['pickup_location', 'pickup_time']);

        $optional = $this->tourPayload();
        unset($optional['emergency_contact'], $optional['emergency_phone']);
        $this->actingAs($customer, 'web')->postJson('/api/tour-bookings', $optional)->assertCreated();
    }

    public function test_emergency_contact_name_needs_a_number(): void
    {
        $this->tourVan();
        $customer = $this->customer();

        $payload = $this->tourPayload();
        unset($payload['emergency_phone']);
        $this->actingAs($customer, 'web')->postJson('/api/tour-bookings', $payload)->assertUnprocessable()->assertJsonValidationErrors(['emergency_phone']);
    }
}
