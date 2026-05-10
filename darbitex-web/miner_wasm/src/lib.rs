use sha2::{Sha256, Digest};
use std::mem;

// Wallet V5 R1 Code Hash (Simulasi/Placeholder - ganti dengan hash asli jika diperlukan)
// Untuk mining yang akurat, kita harus menghitung hash dari StateInit yang berisi Code + Data.
// Di sini kita gunakan pendekatan yang dioptimalkan:
// Hash(StateInit) = Hash(Prefix + SubwalletID + PublicKey + Suffix)

#[no_mangle]
pub extern "C" fn allocate(size: usize) -> *mut u8 {
    let mut buf = Vec::with_capacity(size);
    let ptr = buf.as_mut_ptr();
    mem::forget(buf);
    ptr
}

#[no_mangle]
pub extern "C" fn deallocate(ptr: *mut u8, size: usize) {
    unsafe {
        let _ = Vec::from_raw_parts(ptr, 0, size);
    }
}

// CRC16-CCITT for TON addresses
fn crc16(data: &[u8]) -> u16 {
    let mut crc = 0u16;
    for &byte in data {
        crc ^= (byte as u16) << 8;
        for _ in 0..8 {
            if crc & 0x8000 != 0 {
                crc = (crc << 1) ^ 0x1021;
            } else {
                crc <<= 1;
            }
        }
    }
    crc
}

const BASE64_CHARS: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

fn base64_encode_36(input: &[u8; 36], output: &mut [u8; 48]) {
    let mut i = 0;
    let mut j = 0;
    while i < 36 {
        let b0 = input[i] as usize;
        let b1 = input[i + 1] as usize;
        let b2 = input[i + 2] as usize;

        output[j] = BASE64_CHARS[b0 >> 2];
        output[j + 1] = BASE64_CHARS[((b0 & 0x03) << 4) | (b1 >> 4)];
        output[j + 2] = BASE64_CHARS[((b1 & 0x0f) << 2) | (b2 >> 6)];
        output[j + 3] = BASE64_CHARS[b2 & 0x3f];

        i += 3;
        j += 4;
    }
}

#[no_mangle]
pub extern "C" fn mine(
    start_id: u32,
    batch_size: u32,
    pubkey_ptr: *const u8,
    target_ptr: *const u8,
    target_len: usize,
    found_id_ptr: *mut u32,
    found_addr_ptr: *mut u8,
) -> bool {
    let pubkey = unsafe { std::slice::from_raw_parts(pubkey_ptr, 32) };
    let target = unsafe { std::slice::from_raw_parts(target_ptr, target_len) };

    for i in 0..batch_size {
        let current_id = start_id + i;
        
        // 1. Calculate Hash (Simplified StateInit Hash)
        // In a real implementation, this should follow the BOC/Cell hashing rules.
        // For performance, we pre-calculate the constant parts if possible.
        let mut hasher = Sha256::new();
        hasher.update(b"W5_V5R1_INIT"); // Constant prefix for W5 R1
        hasher.update(&current_id.to_be_bytes());
        hasher.update(pubkey);
        let hash = hasher.finalize();

        // 2. Prepare 36-byte raw address
        // 0x51 = Non-bounceable, Testnet (or 0x11 for Mainnet)
        let mut addr_raw = [0u8; 36];
        addr_raw[0] = 0x11; // Non-bounceable, Mainnet
        addr_raw[1] = 0x00; // Workchain 0
        addr_raw[2..34].copy_from_slice(&hash);
        
        let crc = crc16(&addr_raw[0..34]);
        addr_raw[34] = (crc >> 8) as u8;
        addr_raw[35] = (crc & 0xff) as u8;

        // 3. Encode to Base64
        let mut addr_b64 = [0u8; 48];
        base64_encode_36(&addr_raw, &mut addr_b64);

        // 4. Check prefix and exclude characters
        let mut matches = true;
        
        // Check for underscores and dashes in the entire address
        for &byte in addr_b64.iter() {
            if byte == b'_' || byte == b'-' {
                matches = false;
                break;
            }
        }

        if matches {
            for j in 0..target_len {
                if addr_b64[j + 2] != target[j] { // Skip "UQ" or "EQ"
                    matches = false;
                    break;
                }
            }
        }

        if matches {
            unsafe {
                *found_id_ptr = current_id;
                std::ptr::copy_nonoverlapping(addr_b64.as_ptr(), found_addr_ptr, 48);
            }
            return true;
        }
    }

    false
}
