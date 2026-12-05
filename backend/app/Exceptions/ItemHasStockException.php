<?php

namespace App\Exceptions;

use Exception;

class ItemHasStockException extends Exception
{
    public function __construct(public readonly int $stock)
    {
        parent::__construct('Barang masih memiliki stok. Kosongkan stok lewat menu Stok sebelum menghapus.');
    }
}
