use sha2::{Sha256, Digest};
use std::mem;

// Fungsi hash yang sangat cepat di level WASM
#[no_mangle]
pub extern "C" fn hash_iteration(id: u32, out_ptr: *mut u8) {
    let mut hasher = Sha256::new();
    hasher.update(b"W5_V5R1_INIT");
    hasher.update(&id.to_be_bytes());
    let result = hasher.finalize();
    
    unsafe {
        std::ptr::copy_nonoverlapping(result.as_ptr(), out_ptr, 32);
    }
}

// Memory management untuk JS
#[no_mangle]
pub extern "C" fn allocate(size: usize) -> *mut u8 {
    let mut buf = Vec::with_capacity(size);
    let ptr = buf.as_mut_ptr();
    mem::forget(buf);
    ptr
}
