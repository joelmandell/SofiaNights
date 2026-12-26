# Passenger compartment visual review

The sequence below records fifteen successive edits to the WebGL cabin. Each link opens an inspected Chromium capture. For iteration, the browser kept one simulated bus at a known Sofia platform, hid the HUD and reloaded the cabin functions. The controlled views changed direction, vehicle style, door timing and sample bilingual text. The tram style in this sequence uses the same bus ID and route number for comparison. These images do not verify a route assignment or a specific fleet interior. The passenger models and materials were being developed concurrently.

[Starting view](visual/rides/passes/00.jpg) — a large ticket reader blocked much of the aisle. Square straps, plain seats and an empty ceiling centre provided few landmarks.

| Pass | Change and visual finding |
|---|---|
| [01](visual/rides/passes/01.jpg) | Divided the floor into an aisle and darker seat bays. Checked the contrasting edge tape and access-panel seams while looking down. |
| [02](visual/rides/passes/02.jpg) | Added recessed ceiling panels, ventilation slots and segmented lights. The older tram style has warmer trim. |
| [03](visual/rides/passes/03.jpg) | Fitted opening top panes, latches, gaskets and a lower kick strip. Confirmed the moving street remains visible through the window. |
| [04](visual/rides/passes/04.jpg) | Rounded the overhead rails, added connecting brackets and replaced square straps with tapered hanging loops. Cleared the centre span for a sign. |
| [05](visual/rides/passes/05.jpg) | Built seat shells with a curved profile, integrated grab handle, base and footrest. The near seat still showed an open edge. |
| [06](visual/rides/passes/06.jpg) | Closed the side edges and added a two-colour upholstery motif and piping on the rear panels. |
| [07](visual/rides/passes/07.jpg) | Moved the reader towards the door post and modelled its contactless markings. This uncovered the aisle. A nearby exterior sign still overlaps one window angle. |
| [08](visual/rides/passes/08.jpg) | Added grab bars, low push buttons, contrasting step edges, a tread strip and a door-state lamp. Checked the open doorway during alighting. |
| [09](visual/rides/passes/09.jpg) | Suspended a display above the aisle. The first placement crossed the overhead rails. |
| [10](visual/rides/passes/10.jpg) | Placed route and next-stop text on a depth-tested display texture. A rail bracket still crossed the title. |
| [11](visual/rides/passes/11.jpg) | Shortened and remounted the rails. The screen now has space for both alphabets and wraps longer names. |
| [12](visual/rides/passes/12.jpg) | Added a current-platform badge and colour-coded light strip. Viewed the passenger at the door and checked the gap under the sign. |
| [13](visual/rides/passes/13.jpg) | Added occupants, a separate move into the aisle and a turn toward the door. Checked the first person leaving a seat before crossing the aisle. |
| [14](visual/rides/passes/14.jpg) | Modelled a partition around the driving position, including instrument housing, access hatch and vents. Checked the street view through the front glass. |
| [15](visual/rides/passes/15.jpg) | Marked a contrasting priority seat with a wheelchair pictogram. Cached the fixed vehicle shell in one GPU buffer per ride. Checked the seat and sight line across the cabin. |

## Integrated replay

Run `node tools/test-ride.js` and `python tools/test-ride-visual.py` from the repository root. The browser test uses the real ride adapter, rendered compartments, first-person controls and bundled stops. It holds the simulation at selected stops so boarding and alighting are repeatable. It checks display language, route, next stop, current platform, stop request and display cleanup. A missing stop name is shown as unavailable. No prediction is fabricated.

These checks do not establish device performance. Cabin passengers are local presentation models. Their departures do not transfer a persistent citizen onto the street.

Two combined local runs were interrupted by SIGTERM during the second vehicle. Both isolated replays completed successfully using `python tools/test-ride-visual.py bus` and `python tools/test-ride-visual.py tram`. The no-argument test still runs both vehicles. I inspected the final [bus 72](visual/rides/passes/bus-review.jpg) and [tram 1](visual/rides/passes/tram-review.jpg) frames, including a two-line stop name, the green platform label and red stop request.
