# Sound credits

The city playlist includes ten recordings under CC0, CC BY and public-domain terms.
They were chosen for one thing above all: the game should sound like a good day
out. The gloomy drones and the sad piano that shipped with 3.0 were dropped in
3.1.1 — a city builder has no business sounding like a funeral — and two bright
public recordings were added in their place. Every track is cut to at most four
minutes, faded at both ends, mixed to mono at 24 kHz and normalised to
−19 dBFS RMS so the playlist never jumps in volume.

| track | artist | licence | source |
| --- | --- | --- | --- |
| Balkan Dance (`music/balkan-dance.ogg`) | Bards in Exile | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | https://www.jamendo.com/track/1944189 |
| Polka from The Bartered Bride (`music/polka.ogg`) | Bedřich Smetana, transcription Lt. Col. Jack Kline, United States Marine Band | Public domain | https://commons.wikimedia.org/wiki/File:Three_Dances_from_the_Bartered_Bride_-_I._Polka_-_U.S._Marine_Band.ogg |
| Macedonian tambura improvisation (`music/tambura.ogg`) | Boris Todorović (Tomlija) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | https://freesound.org/s/110333/ |
| The Rose Tree (`music/rose-tree.ogg`) | peakfiddler | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | https://commons.wikimedia.org/wiki/File:The_Rose_Tree.ogg |
| Lofi Fusion Background Music (`music/lofi-fusion.ogg`) | Seth_Makes_Sounds | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | https://freesound.org/s/655516/ |
| Ambient Piano Guitar Texture E (`music/texture-e.ogg`) | deadrobotmusic | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | https://freesound.org/s/703137/ |
| Soundscape — Dust — Ambient Guitar (`music/dust-guitar.ogg`) | Tri-Tachyon | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | https://freesound.org/s/478318/ |
| Market Horo (`music/market-horo.ogg`) | SofiaNights | CC0 1.0 | Original 7/8 folk arrangement |
| Garden Steps (`music/garden-steps.ogg`) | SofiaNights | CC0 1.0 | Original 6/8 plucked strings and keys |
| Last Tram Home (`music/last-tram.ogg`) | SofiaNights | CC0 1.0 | Original lo-fi instrumental |

The last three arrangements are generated offline by `tools/render-sofia-music.py` using synthesized instruments without third-party samples.

## Apartment

These original stereo loops use synthesized instruments at 32 kHz and −19 dBFS RMS.
Run `tools/render-apartment-music.py` to recreate them without third-party samples.

| track | artist | licence | arrangement |
| --- | --- | --- | --- |
| Window Seat (`music/apartment-desk.ogg`) | SofiaNights | CC0 1.0 | Lo-fi electric piano and vibraphone |
| Under the Chestnuts (`music/apartment-jazz.ogg`) | SofiaNights | CC0 1.0 | Swing quartet with brushed drums and walking bass |
| Balcony in May (`music/apartment-guitar.ogg`) | SofiaNights | CC0 1.0 | Fingerpicked nylon guitar in 6/8 |

## Ambience beds

| file | source | licence |
| --- | --- | --- |
| `city.ogg` | *Distant BG city traffic*, USC Cinema / Sunset Editorial Collection, [SSE Library: AMBIENCE](https://archive.org/details/SSE_Library_AMBIENCE) | CC0 1.0 |
| `tram.ogg` | *Light traffic with a few streetcars; voices*, USC Cinema / Sunset Editorial Collection, [SSE Library: AMBIENCE](https://archive.org/details/SSE_Library_AMBIENCE) | CC0 1.0 |

CC BY requires attribution: it is shown in the game under Settings → Music, and
here.

## Onboard announcements

The offline stop clips are synthetic speech generated with Piper 1.9.1.
[Dimitar](https://huggingface.co/rhasspy/piper-voices/blob/main/bg/bg_BG/dimitar/medium/MODEL_CARD)
uses a CC0 Bulgarian dataset and [LJ Speech](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/ljspeech/medium/MODEL_CARD)
uses a public-domain English dataset. No voice model or operator recording
is distributed. Stop labels follow the bundled Sofia GTFS and OSM fixtures.
English labels are game translations. Run tools/build-stop-audio.py with a
directory containing both medium ONNX models and their JSON configurations.
