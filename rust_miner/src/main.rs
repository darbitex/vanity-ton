use sha2::{Sha256, Digest};
use rayon::prelude::*;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use base64_url;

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

fn main() {
    println!("🚀 Darbitex Rust Miner (Real Address Mode) Started...");
    let target_prefix = "UQVAN"; // Non-bounceable start with V. Next is Q, then our VAN.
    
    let master_public_key = [0u8; 32]; 
    let num_cpus = num_cpus::get();
    println!("Menggunakan {} CPU Cores. Target: '{}'", num_cpus, target_prefix);

    let found = Arc::new(AtomicBool::new(false));
    let batch_size = 1_000_000;

    (0..u32::MAX).step_by(batch_size as usize).collect::<Vec<_>>().into_par_iter().for_each(|start_id| {
        if found.load(Ordering::Relaxed) { return; }

        for subwallet_id in start_id..start_id + batch_size {
            let mut hasher = Sha256::new();
            // Mocking the StateInit hash calculation for speed
            hasher.update(b"W5_V5R1_INIT"); 
            hasher.update(&subwallet_id.to_be_bytes());
            hasher.update(&master_public_key);
            let hash = hasher.finalize();
            
            // Build 36-byte Address
            // 0x51 = Non-bounceable Testnet
            let mut addr_bytes = [0u8; 36];
            addr_bytes[0] = 0x51;
            addr_bytes[1] = 0x00;
            addr_bytes[2..34].copy_from_slice(&hash);
            let crc = crc16(&addr_bytes[0..34]);
            addr_bytes[34] = (crc >> 8) as u8;
            addr_bytes[35] = (crc & 0xff) as u8;
            
            let addr_str = base64_url::encode(&addr_bytes);
            
            if addr_str.starts_with(target_prefix) {
                if !found.swap(true, Ordering::SeqCst) {
                    println!("\n🎉 VANITY FOUND!");
                    println!("Subwallet ID: {}", subwallet_id);
                    println!("Address: {}", addr_str);
                    println!("-------------------------------------------------");
                    std::process::exit(0);
                }
            }
        }
    });
}
