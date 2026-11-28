# Strait Watch

A live view of ship traffic in Danish waters, built from what ships broadcast over AIS and drawn over a flat map of the coast.

## Ships and their data

**Vessel**:
A ship that has broadcast at least one AIS message inside the Watch Area, identified by its MMSI.
_Avoid_: Ship (in code and UI copy), boat, target

**Position Report**:
An AIS message giving a Vessel's position, course, speed and heading at one moment.
_Avoid_: Ping, fix, update

**Transponder Facts**:
What a Vessel's AIS transponder says about the ship itself: name, call sign, IMO number, type and dimensions.
_Avoid_: Static data, vessel details, metadata

**Crew-entered Voyage**:
The destination, ETA and draught that the ship's crew typed into the transponder. Shown as the crew's claim, never as a schedule.
_Avoid_: Schedule, route, itinerary, voyage plan

**Nav Status**:
The navigational state a Vessel reports for itself, such as under way, at anchor or moored.
_Avoid_: State, mode

**Stale**:
A Vessel that has sent no Position Report for 10 minutes. It is drawn faded until it reports again, and is removed after 30 minutes.
_Avoid_: Lost, offline, inactive

**Vessel Class**:
The display group a Vessel's AIS ship type falls into: cargo, tanker, passenger (ferries included) or other.
_Avoid_: Category, kind, ship type (for the group)

**Vessel Card**:
The panel showing one picked Vessel's Transponder Facts, Nav Status and Crew-entered Voyage.
_Avoid_: Popup, detail panel, tooltip

## The map

**Watch Area**:
The sea covered by the Overview: Skagerrak, Kattegat, the Belts, Øresund and the western Baltic including Bornholm.
_Avoid_: Bounding box, region, Danish waters (in code)

**Overview**:
The flat-map view of the whole Watch Area that the app opens on: land as flat shapes on a dark sea, tilted to a misty horizon.
_Avoid_: Map, world view

**Strait**:
One of a fixed, curated set of narrow waters (Øresund, Storebælt, Lillebælt, Skagen) that has its own Close-up. A Vessel is in a Strait when its position lies inside that Close-up's extent.
_Avoid_: Zone, area, region

**Close-up**:
The high-detail view of one Strait that the camera flies into when a Vessel there is picked: its fine flat land (harbours, piers, small islands) fades in over the Overview's.
_Avoid_: Zoom, detail view, inset

## The worker

**Feed Source**:
Where the worker's AIS messages come from: the live aisstream feed, or a Capture replayed in its place. The rest of the worker can't tell which one runs.
_Avoid_: Feed, stream, provider

**Vessel Registry**:
The worker's record of every Vessel's latest state, built from what the Feed Source yields; it marks Vessels Stale and removes them.
_Avoid_: Store, cache, vessel map

## Testing

**Capture**:
A recording of real aisstream messages that is replayed into the worker in tests and in local development, in place of the live feed.
_Avoid_: Fixture, mock feed, recording
