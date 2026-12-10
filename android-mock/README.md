# Android mock

Install `dist/ACL-Rehab-Mock.apk` on an Android 8.0 or newer device. Open **ACL Rehab Mock** and tap **Connect** for the simulated unit. The APK contains the supplied Figma screen artwork, including revised two-channel fitting, pad check, unit status, and physio setup screens. Native buttons overlay the artwork.

From **Today**, start a session, follow the fitting diagram, enter pain, and choose a strength level. Fast demo timing is the default. It uses 4 s per squeeze including ramps and 3 s of rest. Tap the timing row on **Today** to switch to full plan timing, with a 2 s ramp up, a 12 s hold, a 2 s ramp down and 50 s between squeezes. Ten squeezes take 10 min 10 s in full plan timing before the self-paced leg lifts. Stop opens the recovery choices and an interrupted squeeze still requires rest before restarting. Physio setup uses the demo PIN **1234**.

Under **Send to your physio**, choose **Save demo report file** and save it to Downloads. Copy the JSON to the PC and choose it under **Add report** in the local dashboard. Repeated exports of the same finished demo session retain the same ID and contents.

The simulated finger clip starts fitted. Tap its row or the live heart reading to remove or refit it. Clip loss clears the live reading and the session continues. Check-in and check-out save a simulated resting reading after 5 uninterrupted seconds with fast demo timing or 60 seconds with full plan timing. Patients can continue without a reading. The demo has no beat intervals, so HRV is unavailable.

On **Straight leg lifts**, watch or replay the movement preview, then tap **Start tilt demo**. Start with the phone flat and screen up. Tilt the top edge past 25° and lower it to within 10° of flat. The display shows live phone tilt and counts each full cycle. You can reopen the guide without clearing the count. These thresholds are for a bench demo. Measuring knee bend or sag requires a second segment sensor. Phones without a gravity sensor show motion as unavailable.

Each simulated **Squeeze** starts with a brief phone vibration cue. The rest and leg lift phases are quiet. Stop, back, and leaving the app cancel the cue. The vibration is mechanical feedback for the demo. The app has no Bluetooth or network access and controls no stimulator.

## Rebuild

Run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\android-mock\BUILD-APK.ps1` from the project directory. The script accepts `-Sdk` and `-Jdk` to override its default Windows paths. It requires installed Android platform 35, build tools 35.0.0, and a JDK, and uses no package downloads.
