# Tests replay a Capture and never call real aisstream

No test, and no CI run, connects to aisstream.io. We record a Capture of about 10 minutes of real messages from the Watch Area once and replay it into the worker. Web tests get a fake SSE stream that the same Capture feeds. Replaying a Capture is also the local development mode, so working on the app needs no `AISSTREAM_API_KEY`. This is the same rule the FSD simulator has for Jev.
