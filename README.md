# RentWheels
 
### Vehicle Rental & Bicol Tour Van Booking System
 
A web-based vehicle rental and tour van booking platform that makes booking easier and more convenient. RentWheels
lets customers explore vehicles, reserve rental dates on a calendar, and book a tour van for destinations around the
Bicol Region.
 
Developed as a final project for **Systems Analysis and Design (BSIT)**.
 
---
 
## Preview
 
### Homepage
 
![RentWheels Homepage](screenshots/homepage.png)
 
### Vehicles
 
| Vehicle categories | Reservation request form |
| :---: | :---: |
| ![Vehicles](screenshots/vehicles.png) | ![Reservation form](screenshots/vehicles-rent.png) |
 
### Tour Van
 
| Tour Van reservation | Bicol routes |
| :---: | :---: |
| ![Tour Van](screenshots/tourvan.png) | ![Tour routes](screenshots/tourvan-route.png) |
 
### Admin Dashboard
 
![Admin Dashboard](screenshots/adminpanel.png)
 
---

## Features

## Customer features

- **Create an account and sign in**, with email verification.
- **Recover a forgotten password** using the password-reset process.
- **Browse vehicles** by category, view rates and availability, and choose rental dates using the booking calendar.
- **Request a vehicle rental** with pick-up and return dates, contact details, driver’s license information and ID photo, pick-up time and location, and optional notes.
- **Plan a Bicol tour van trip** by choosing a route, date, and guest count. Tour requests can also include pick-up details, emergency contact information, notes, and optional add-ons such as pick-up service or extra stops.
- **Browse the Bicol Route Board** on its own page and use the route details to plan a tour.
- **Choose to pay the configured deposit or the full booking total by GCash QR** after a booking request, then upload the receipt for administrator verification. After a deposit is verified, pay the remaining balance.
- **Review a booking request** before submitting it and see the estimated total.
- **View booking history and status** for vehicle rentals and tours.
- **Cancel pending bookings before any deposit has been paid or submitted.** Cancelling closes the unpaid payment transaction; the payment link cannot be used afterward. Once a receipt is submitted or a deposit is verified, contact RentWheels to request cancellation.
- **Manage profile details**, including username, phone number, profile photo, and password.
- **Use dark mode** and show or hide passwords; password fields block clipboard and drag/drop actions.
- **Read and submit reviews** with a rating from 1 to 5 stars. Approved reviews show a masked username.
- **Book a tour van after signing in or creating a customer account.** An account is also required to book a vehicle rental, manage bookings, or submit a review.

## Admin and Staff features

- **Navigate the dashboard, booking, store operations, and report/transaction pages** from the sidebar; management tables are paginated.
- **Review bookings** and update vehicle or tour booking statuses. Staff must use the return checklist to complete a vehicle booking.
- **Prepare the daily pickup and return schedule** and record odometer, fuel level, vehicle condition, keys, and customer acknowledgment.
- **View a confirmed renter’s license ID on or after the scheduled pickup date** for the handover.
- **Record in-person cash** for the configured deposit or full booking total; after a deposit is verified, only the remaining balance can be recorded. Cash remains pending until an Admin reconciles it.
- **Export transaction reports as CSV** and review payment status and evidence.

## Admin-only features

Admins have the features above, plus the ability to:

- **Create and manage Admin and Staff accounts.**
- **Manage customer accounts**, including deleting accounts.
- **Approve or reject submitted reviews** and see each review’s approval status.
- **Verify or reject payment receipts**, access private license-ID images, and review audit logs.
- **Add vehicles** with details, rates, categories, status, and an optional photo.
- **Set vehicle availability** to Available, Limited, or Unavailable.
- **Remove vehicles** from the fleet.
- **Reconcile reported cash payments** by verifying or rejecting them.

Staff cannot manage accounts, vehicles, or reviews, and cannot verify/reject payments. Customer accounts cannot access staff cash-reporting or license-ID functions.

## Booking statuses

- **Pending:** Awaiting administrator review.
- **Confirmed:** Approved.
- **Cancelled:** Cancelled by the customer while pending, or by an administrator.
- **Completed:** The rental or tour has finished.

**Please note:** Submitting a booking sends a request for approval; it does not automatically confirm the booking. GCash payments are manual transfers: an administrator must verify each uploaded receipt. RentWheels does not connect to a payment gateway and never asks customers for their GCash MPIN or OTP.

---

## Built With
 
| Technology   | Purpose                      |
| ------------ | ---------------------------- |
| React 18     | Frontend                     |
| React Router | Page navigation              |
| Tailwind CSS | UI styling                   |
| Axios        | API requests                 |
| Vite         | Development and build tool   |
| Laravel      | Backend framework            |
| PHP          | Backend programming language |
| MySQL        | Database                     |
 
---
 
## Project Structure
 
```
rentwheels/
├── frontend/       # React application
│   ├── src/
│   ├── public/
│   └── package.json
│
├── backend/        # Laravel application
│   ├── app/
│   ├── database/
│   ├── routes/
│   ├── public/
│   └── tests/
│
├── screenshots/    # Images used in this README
└── README.md
```
 
---
 
## Getting Started
 
### Requirements
 
- PHP 8.3+
- Composer
- Node.js 18+
- MySQL
- XAMPP (recommended)
### 1. Clone the Repository
 
```bash
git clone https://github.com/oyaabol-1213/rentwheels.git
cd rentwheels
```
 
### 2. Set Up the Database
 
1. Start MySQL using XAMPP.
2. Open phpMyAdmin.
3. Create a database named `vehicle_rentals`.
4. Import `backend/database/vehicle_rentals.sql` once to create the base tables and starter admin account.
### 3. Configure the Backend
 
```bash
cd backend
composer install
copy .env.example .env
php artisan key:generate
```
 
> On Mac or Linux, use `cp .env.example .env` instead of `copy`.
 
Check the database settings in your `.env` file:
 
```env
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=vehicle_rentals
DB_USERNAME=root
DB_PASSWORD=
 
SESSION_DRIVER=file
CACHE_STORE=file
QUEUE_CONNECTION=sync
```
 
Configure the database credentials in `backend\.env`, then apply the incremental schema updates after the one-time SQL import:
 
```bash
php artisan migrate
php artisan serve
```
 
Run `php artisan migrate` again after pulling updates so new schema changes are applied. Do not re-import the SQL dump over a database containing bookings or users.

Backend URL: `http://localhost:8000`
 
### 4. Configure the Frontend
 
Open another terminal:
 
```bash
cd frontend
npm install
npm run dev
```
 
Frontend URL: `http://localhost:5173`
 
---
 
## Default Admin Account
 
The database file includes a Super Admin account:
 
| Email                   | Role        |
| ----------------------- | ----------- |
| `admin@rentwheels.com`  | Super Admin |
 
Ask your group for the password. Customers create their own accounts from the **Log in → Sign up** panel. Admins can create Staff accounts from the Admin dashboard.

## Manual GCash payments

- The supplied QR image is served from `frontend/public/needs/gcash-qr.jpg`.
- Configure `BOOKING_DEPOSIT_PERCENT`, `GCASH_RECIPIENT_NAME`, and `GCASH_QR_IMAGE` in `backend\.env` (defaults are 50%, the masked recipient label, and the supplied QR path).
- Customers scan the QR in GCash, choose the configured deposit or full booking total for their first payment, then submit their GCash reference and receipt image. After a deposit is verified, only the remaining balance can be paid. Admins verify or reject receipts from **Reports and transactions**.
- Uploaded license IDs and payment receipts are stored on Laravel's private `local` disk. Do not move them into `backend/public` or expose them through a public storage link.
- Verify the QR recipient in the official GCash app before paying. The app must display the intended recipient; never rely only on the masked label shown on this site.

## Collaborator workflow (Windows)

1. Pull the latest repository changes.
2. Start MySQL and ensure the `vehicle_rentals` database is available.
3. In `backend`, run `composer install` if dependencies changed, then `php artisan migrate`.
4. In `frontend`, run `npm install` if the package manifest changed.
5. Start the Laravel and Vite development servers in separate terminals.
6. Never share `.env`, private uploads, account passwords, or GCash verification codes. Keep personal environment values out of commits.
 
---
 
## Booking Status
 
| Status    | Description                                          |
| --------- | ---------------------------------------------------- |
| Pending   | Waiting for administrator approval                   |
| Confirmed | Booking request approved                             |
| Cancelled | Cancelled by the customer (while pending) or by an admin |
| Completed | The rental or tour is finished                       |
 
---
 
## Running Tests
 
```bash
cd backend
php artisan test
```
 
The tests cover booking availability, double-booking prevention, add-on prices, vehicle photo upload,
vehicle status changes and validation of the booking forms.
 
---
 
## Project Information
 
|              |                             |
| ------------ | --------------------------- |
| **Project**  | RentWheels                  |
| **Category** | Web-Based Booking System    |
| **Course**   | BSIT                        |
| **Subject**  | Systems Analysis and Design |
| **Frontend** | React + Tailwind CSS        |
| **Backend**  | Laravel + PHP               |
| **Database** | MySQL                       |
 
---
 
## License
 
This project was developed for academic purposes.
 
---
 
**RentWheels** | Making every trip easier, one booking at a time.
 
