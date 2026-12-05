<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ItemController;
use App\Http\Controllers\Api\OrderController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\StockController;
use Illuminate\Support\Facades\Route;

Route::post('/auth/register', [AuthController::class, 'register']);
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:login');

Route::middleware('auth:sanctum')->group(function (): void {
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/auth/me', [AuthController::class, 'me']);

    Route::get('/items', [ItemController::class, 'index']);
    Route::get('/items/{id}', [ItemController::class, 'show'])->whereNumber('id');

    Route::middleware('role:ADMIN')->group(function (): void {
        Route::post('/items', [ItemController::class, 'store']);
        Route::put('/items/{id}', [ItemController::class, 'update'])->whereNumber('id');
        Route::delete('/items/{id}', [ItemController::class, 'destroy'])->whereNumber('id');
        Route::post('/items/{id}/image', [ItemController::class, 'uploadImage'])->whereNumber('id');
        Route::delete('/items/{id}/image', [ItemController::class, 'deleteImage'])->whereNumber('id');

        Route::post('/items/{id}/restock', [StockController::class, 'restock'])->whereNumber('id');
        Route::post('/items/{id}/stock-opname', [StockController::class, 'opname'])->whereNumber('id');
        Route::get('/items/{id}/movements', [StockController::class, 'movements'])->whereNumber('id');
    });

    Route::post('/orders', [OrderController::class, 'store'])->middleware('role:CASHIER,MEMBER');
    Route::get('/orders', [OrderController::class, 'index']);
    Route::get('/orders/{id}', [OrderController::class, 'show'])->whereNumber('id');

    Route::get('/reports/sales', [ReportController::class, 'sales'])->middleware('role:ADMIN');
});
