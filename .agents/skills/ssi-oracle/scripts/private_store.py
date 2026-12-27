"""Owner-only POSIX stores used by the offline workspace and the teaching index."""

import ctypes
import fcntl
import os
import stat
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

HOME = Path.home() / ".local/share/diveslate"
CAP = 256 * 1024 * 1024


def public_tree(directory):
    """Recognize a checkout, a source archive or a deployable DiveSlate export."""
    return (
        os.path.lexists(directory / ".git")
        or (directory / "tools/public-files.txt").is_file()
        or ((directory / "manifest.json").is_file() and (directory / "index.html").is_file())
    )


def owner_dir(path, *, create=False):
    """Validate an absolute, owned, unshared directory outside distributable trees."""
    path = Path(path).expanduser().absolute()
    if path.resolve() != path or any(public_tree(p) for p in (path, *path.parents)):
        raise ValueError("Choose owner storage outside a repository with no linked directories.")
    if create:
        path.mkdir(parents=True, exist_ok=True, mode=0o700)
    mode = path.lstat()
    if not stat.S_ISDIR(mode.st_mode) or mode.st_uid != os.getuid() or mode.st_mode & 0o077:
        raise ValueError("Use a directory owned by this account with mode 0700.")
    return path


def check_file(info):
    """Reject devices, shared files and alternate links to the same inode."""
    if (
        not stat.S_ISREG(info.st_mode)
        or info.st_nlink != 1
        or info.st_uid != os.getuid()
        or info.st_mode & 0o077
    ):
        raise ValueError("Use an unshared owner-only regular file with mode 0600.")


def read(path, limit=CAP, *, private=True):
    """Bound an input read. Public export inputs may be read from their original private project."""
    path = Path(path).expanduser().absolute()
    if path.resolve() != path or path.is_symlink() or not path.is_file():
        raise ValueError("A required source is missing or linked.")
    if private:
        owner_dir(path.parent)
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        before = os.fstat(fd)
        if private:
            check_file(before)
        if not stat.S_ISREG(before.st_mode) or before.st_size > limit:
            raise ValueError("Choose a regular file inside the supported size limit.")
        data = stream.read(before.st_size + 1)
        after = os.fstat(fd)
        if private:
            check_file(after)
        if (
            len(data) != before.st_size
            or after.st_mtime_ns != before.st_mtime_ns
            or after.st_ctime_ns != before.st_ctime_ns
            or not os.path.samestat(after, path.lstat())
        ):
            raise ValueError("The input changed during the read. Retry with a stable copy.")
        return data


@contextmanager
def locked(path):
    """Take an exclusive, non-waiting directory lock for one owner transaction."""
    folder = owner_dir(path, create=True)
    token = os.open(folder, os.O_DIRECTORY | os.O_NOFOLLOW | os.O_RDONLY)
    try:
        fcntl.flock(token, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield folder
        os.fsync(token)
    finally:
        os.close(token)


def rename_new(source, destination):
    """Commit a first copy atomically on Linux, preserving a concurrent creator's file."""
    if not sys.platform.startswith("linux") or source.parent != destination.parent:
        raise ValueError("First saves need Linux and a temporary file in the destination directory.")
    try:
        rename = ctypes.CDLL(None, use_errno=True).renameat2
    except AttributeError as error:
        raise ValueError("First saves require renameat2 support.") from error
    rename.argtypes = [ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_char_p, ctypes.c_uint]
    rename.restype = ctypes.c_int
    directory = os.open(source.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        # RENAME_NOREPLACE has no interval with both a published name and a staging hard link.
        if rename(directory, os.fsencode(source.name), directory, os.fsencode(destination.name), 1):
            code = ctypes.get_errno()
            raise OSError(code, os.strerror(code))
    finally:
        os.close(directory)


def replace(path, data, *, expected=None, before_commit=None):
    """Atomically publish verified bytes while holding the parent's lock. None requires a new file."""
    path = Path(path).expanduser().absolute()
    folder = owner_dir(path.parent)
    if len(data) > CAP:
        raise ValueError("Owner output exceeds the supported size.")
    fd, temporary = tempfile.mkstemp(dir=folder, prefix=".pending-")
    tmp = Path(temporary)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        if read(tmp) != data:
            raise ValueError("The temporary output failed its read-back check.")
        if before_commit is not None:
            before_commit()
        if expected is None:
            rename_new(tmp, path)
        else:
            if read(path) != expected:
                raise ValueError("The destination changed. Start again from its latest revision.")
            os.replace(tmp, path)
        if read(path) != data:
            raise ValueError("The saved output failed its read-back check.")
    finally:
        tmp.unlink(missing_ok=True)


def previous(path):
    """Return verified existing bytes, preserving the difference between absent and invalid."""
    return read(path) if os.path.lexists(path) else None
