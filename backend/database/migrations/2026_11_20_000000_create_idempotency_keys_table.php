<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('idempotency_keys', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->string('key', 64);
            $table->char('request_hash', 64);
            $table->foreignId('order_id')->nullable()->constrained()->restrictOnDelete();
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['user_id', 'key']);
            $table->unique('order_id');
        });

        DB::statement(
            'ALTER TABLE idempotency_keys ADD CONSTRAINT idempotency_keys_key_length_check CHECK (char_length("key") BETWEEN 16 AND 64)'
        );
        DB::statement(
            'ALTER TABLE idempotency_keys ADD CONSTRAINT idempotency_keys_request_hash_length_check CHECK (char_length(request_hash) = 64)'
        );
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('idempotency_keys');
    }
};
