# Next.js, React Three Fiber and Perron, not plain Three.js

The prototype is plain Three.js; the app is Next.js 16, React 19 and TypeScript, with the 3D scene in React Three Fiber (and drei) and every piece of UI around it from Perron (`@mylder/perron`). That is the same base as the FSD simulator, and it gives React for the panels, Vessel card and legend. Performance holds because the point cloud stays one raw `THREE.Points` buffer that React never re-renders per point; Vessels update through refs, not React state.
