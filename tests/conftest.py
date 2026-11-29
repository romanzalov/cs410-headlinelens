import os
import sys
from pathlib import Path

# Never make live LLM calls from the test suite.
os.environ["HEADLINELENS_LLM"] = "off"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
