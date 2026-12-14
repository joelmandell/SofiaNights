# Passenger car references

The dimensions table in [car-dimensions.js](../game/js/car-dimensions.js) is an adaptation of [vehicle-makes-models](https://github.com/gor3a/vehicle-makes-models/tree/ad1d97654d7ac50b393bfeafad3b8b21f5f15657) by gor3a, compiled from [autoevolution.com](https://www.autoevolution.com/). The adapted table is available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Each record lists make, model, selected body class, representative generation, start year and four measurements in millimetres (length, width, height, wheelbase). Width conventions can differ between manufacturers.

To reproduce the table, download data/vehicles.sqlite from the linked revision and run
`python tools/cars/street-dimensions.py vehicles.sqlite game/js/car-dimensions.js`.
The selection prefers the latest available generation through 2025 with plausible values and uses one engine record per nameplate. The following references supply missing dimensions or correct outliers.

* [Mazda CX-60 wheelbase](https://media-assets.mazda.eu/raw/upload/mazdase/globalassets/mms-local-pages/brochures-and-pricelists/mazda_cx-60_se_2026-01-01.pdf#page=17)
* [Mitsubishi Eclipse Cross](https://habtoormotors.com/mitsubishi/wp-content/themes/mitsubishi/page-templates/brochures/eclipse_cross.pdf#page=2)
* [Daewoo Kalos](https://australiancar.reviews/review-daewoo-kalos-2003-04/)
* [Daewoo Evanda](https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/daewoo/evanda/1generation/995220/)
* [Infiniti Q30](https://autocatalogarchive.com/wp-content/uploads/2016/11/Infiniti-Q30-2016-UK.pdf#page=17)

The geometry is original procedural artwork. The silhouette, lights and trim are approximations. The same traffic class retains its existing road footprint, and the dimensions set relative proportions inside it.
