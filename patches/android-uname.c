// Under ARM translation (x86_64 emulators) uname() reports the host CPU. Blood's runtime picks
// system call numbers from it and then gets killed by seccomp. This binary is always aarch64.
#include <string.h>
#include <sys/syscall.h>
#include <sys/utsname.h>
#include <unistd.h>

int uname(struct utsname *name) {
    int result = syscall(SYS_uname, name);
    if (result == 0) strcpy(name->machine, "aarch64");
    return result;
}
