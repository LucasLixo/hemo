//! A size-limited directory of cache files; the oldest are removed first.
use std::fs;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

/// A file name for any key.
pub fn name(key: &str, extension: &str) -> String {
    let mut hash = DefaultHasher::new();
    key.hash(&mut hash);
    format!("{:016x}.{extension}", hash.finish())
}

/// `None` when absent or older than `max_age`.
pub fn read(dir: &Path, name: &str, max_age: Option<Duration>) -> Option<Vec<u8>> {
    let file = dir.join(name);
    if let Some(max_age) = max_age {
        let age = fs::metadata(&file).ok()?.modified().ok()?.elapsed().unwrap_or_default();
        if age > max_age {
            return None;
        }
    }
    fs::read(file).ok()
}

/// Stores an entry and keeps the directory within `limit` bytes. Failing to cache is not an error.
pub fn write(dir: &Path, name: &str, bytes: &[u8], limit: u64) {
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    // The old content is stale even when the new one is too big to keep.
    let _ = fs::remove_file(dir.join(name));
    if bytes.len() as u64 > limit || fs::create_dir_all(dir).is_err() {
        return;
    }
    let tmp = dir.join(format!("{}.tmp", COUNTER.fetch_add(1, Ordering::Relaxed)));
    if fs::write(&tmp, bytes)
        .and_then(|_| fs::rename(&tmp, dir.join(name)))
        .is_err()
    {
        let _ = fs::remove_file(&tmp);
    }
    trim(dir, limit);
}

pub fn trim(dir: &Path, limit: u64) {
    let Ok(entries) = fs::read_dir(dir) else { return };
    let mut files: Vec<_> = entries
        .filter_map(|e| {
            let e = e.ok()?;
            let meta = e.metadata().ok()?;
            meta.is_file()
                .then(|| Some((meta.modified().ok()?, meta.len(), e.path())))?
        })
        .collect();
    // Newest first: everything past the limit goes.
    files.sort_by(|a, b| b.0.cmp(&a.0));
    let mut total = 0;
    for (_, size, path) in files {
        total += size;
        if total > limit {
            let _ = fs::remove_file(path);
        }
    }
}

pub fn clear(dir: &Path) -> std::io::Result<()> {
    match fs::remove_dir_all(dir) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evicts_the_oldest_and_expires() {
        let dir = std::env::temp_dir().join(format!("hemo-cache-{}", std::process::id()));
        clear(&dir).unwrap();
        let pause = || std::thread::sleep(Duration::from_millis(30));
        for key in ["a", "b", "c"] {
            write(&dir, key, &[0; 40], 100);
            pause();
        }
        assert!(read(&dir, "a", None).is_none());
        assert!(read(&dir, "b", None).is_some() && read(&dir, "c", None).is_some());
        assert!(read(&dir, "c", Some(Duration::from_millis(1))).is_none());
        // Too big to keep: not stored, and the previous version is gone.
        write(&dir, "c", &[0; 101], 100);
        assert!(read(&dir, "c", None).is_none() && read(&dir, "b", None).is_some());
        clear(&dir).unwrap();
        assert!(read(&dir, "b", None).is_none());
    }
}
