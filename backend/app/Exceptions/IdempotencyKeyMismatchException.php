<?php

namespace App\Exceptions;

use RuntimeException;

class IdempotencyKeyMismatchException extends RuntimeException
{
    public function __construct()
    {
        parent::__construct('Idempotency key sudah dipakai untuk permintaan yang berbeda.');
    }
}
