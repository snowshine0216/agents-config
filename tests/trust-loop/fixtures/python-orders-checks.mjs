// Python unittest suites (submit, property, fuzz) for the disposable orders pilot fixture.
import { layoutVars, render } from './python-orders-render.mjs';

export const testSubmitPy = (layout) => render('test_submit.py', layoutVars(layout));
export const testPropertiesPy = (layout) => render('test_properties.py', layoutVars(layout));
export const testFuzzPy = (layout) => render('test_fuzz.py', layoutVars(layout));
