"""Virus scan hook: ClamAV when a socket is configured, otherwise a no-op that records 'not scanned'."""
from __future__ import annotations

import socket
import struct

from django.conf import settings
from django.utils.module_loading import import_string


class NullScanner:
    def scan(self, data: bytes) -> str:
        return "not_scanned"


class ClamAVScanner:
    """INSTREAM over a unix/TCP socket (CLAMAV_SOCKET=host:port or a unix socket path)."""

    def scan(self, data: bytes) -> str:
        target = settings.CLAMAV_SOCKET
        if not target:
            return "not_scanned"
        try:
            if ":" in target and not target.startswith("/"):
                host, port = target.rsplit(":", 1)
                sock = socket.create_connection((host, int(port)), timeout=10)
            else:
                sock = socket.socket(socket.AF_UNIX)
                sock.settimeout(10)
                sock.connect(target)
            with sock:
                sock.sendall(b"zINSTREAM\0")
                for i in range(0, len(data), 8192):
                    chunk = data[i:i + 8192]
                    sock.sendall(struct.pack("!I", len(chunk)) + chunk)
                sock.sendall(struct.pack("!I", 0))
                reply = sock.recv(1024).decode(errors="ignore")
            return "infected" if "FOUND" in reply else ("clean" if "OK" in reply else "error")
        except OSError:
            return "error"


def scan(data: bytes) -> str:
    return import_string(settings.VIRUS_SCANNER)().scan(data)
