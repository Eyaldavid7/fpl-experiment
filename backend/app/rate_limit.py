"""Application-wide rate limiter instance.

Separated into its own module to avoid circular imports between
``app.main`` and endpoint modules that need to apply per-route limits.
"""

from slowapi import Limiter
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address, default_limits=["60/minute"])
