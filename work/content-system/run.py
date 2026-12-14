"""Run the demo from any folder, e.g. python work/content-system/run.py serve"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from content_system.__main__ import main  # noqa: E402

sys.exit(main())
