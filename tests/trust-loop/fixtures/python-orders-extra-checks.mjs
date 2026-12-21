// Python bounded model, replay suite, and trust-loop/check-v1 envelope runner for the orders pilot.
import { layoutVars, render } from './python-orders-render.mjs';

export const testModelPy = (layout) => render('test_model.py', layoutVars(layout));
export const testReplayPy = (layout) => render('test_replay.py', layoutVars(layout));
export const runCheckPy = () => render('run_check.py');
