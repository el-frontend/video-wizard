"""Stream a regular file through a descriptor-relative, symlink-free directory walk."""
import os
import shutil
import stat
import sys
from contextlib import ExitStack
from pathlib import Path

DIRECTORY = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW


def stream(root, relative):
    root_path = Path(root)
    source = Path(relative)
    if not root_path.is_absolute() or source.is_absolute() or not source.parts or ".." in source.parts:
        raise ValueError("invalid source path")

    with ExitStack() as stack:
        directory = os.open("/", DIRECTORY)
        stack.callback(os.close, directory)
        for part in (*root_path.parts[1:], *source.parts[:-1]):
            directory = os.open(part, DIRECTORY, dir_fd=directory)
            stack.callback(os.close, directory)
        fd = os.open(source.name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
        with os.fdopen(fd, "rb") as file:
            if not stat.S_ISREG(os.fstat(file.fileno()).st_mode):
                raise ValueError("regular file required")
            shutil.copyfileobj(file, sys.stdout.buffer, length=1024 * 1024)
            sys.stdout.buffer.flush()


if __name__ == "__main__":
    try:
        stream(*sys.argv[1:])
    except (OSError, ValueError):
        sys.exit(1)
