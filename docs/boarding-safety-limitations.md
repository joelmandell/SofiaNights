# Boarding safety: current scope and limits

Simulated bus boarders reserve their approach corridor before walking to their assigned stopped bus. The assigned bus is allowed as the boarding destination; other indexed vehicles, trams and conflicting reservations can block admission or movement. Cancellation restores the previous destination and, when needed, keeps an emergency occupancy claim while the passenger clears the roadway or the bus footprint. A blocked exit retains its claim and is retried.

The protection does not yet cover legacy tram boarding or the legacy `off > 0` alighting path. Real network tram alighting is not currently implemented. Passengers assigned to the same bus share a corridor; passenger-to-passenger separation within that group has not been verified. A permanently obstructed cancelled passenger can remain stationary indefinitely while retaining occupancy.

Live transit observations cannot be commanded to yield and may jump or replace a simulated vehicle. The assigned simulated bus is cancelled if it becomes hidden or retired, but an actual feed-transition boarding scenario has not been verified. The automated boarding test uses real simulation and renderer update methods with controlled fixtures; it does not establish browser or Android visual behavior or device performance.
