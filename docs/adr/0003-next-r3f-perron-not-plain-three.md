# Next.js, React Three Fiber and Perron, not plain Three.js

The UI half is superseded by ADR 0013: components come from ui-sdk, styled with Perron's tokens.

The prototype is plain Three.js; the app is Next.js 16, React 19 and TypeScript, with the 3D scene in React Three Fiber (and drei) and every piece of UI around it from Perron (`@mylder/perron`). That is the same base as the FSD simulator, and it gives React for the panels, Vessel card and legend. Performance holds because the land stays raw three buffers that React never re-renders per vertex (a point cloud when this was written, a flat mesh since ADR 0012); Vessels update through refs, not React state.
