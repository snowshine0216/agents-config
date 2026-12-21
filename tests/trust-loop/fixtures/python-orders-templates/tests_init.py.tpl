COUNTS = {}  # executed case counts recorded by the tests themselves
EXECUTED = []  # markers of marked assertions that actually ran, recorded by the assertions themselves

class MarkedFailure(AssertionError):
    """Failure of a uniquely identified assertion; the identity travels in `marker`, never in rendered text."""
    def __init__(self, marker, detail):
        super().__init__(marker)
        self.marker, self.detail = marker, detail

def assert_marked(marker, actual, expected):
    EXECUTED.append(marker)
    if actual != expected:
        raise MarkedFailure(marker, f'{actual!r} != {expected!r}')
