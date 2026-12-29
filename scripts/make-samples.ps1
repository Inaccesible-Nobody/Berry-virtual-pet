param([string]$Out)
Add-Type -AssemblyName System.Speech
New-Item -ItemType Directory -Force $Out | Out-Null
$f = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo 16000, Sixteen, Mono
$lines = "Let's get the work mode on.", "Play Blinding Lights by The Weeknd on Spotify.", "Set a timer for ten minutes.", "Text mom I will be late tonight.", "Search YouTube for lo-fi beats.", "Turn the volume down to twenty.", "Hey Berry, open Chrome in the background."
$i = 0
foreach ($l in $lines) { $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SelectVoice($(if ($i % 2) { 'Microsoft Zira Desktop' } else { 'Microsoft David Desktop' })); $s.SetOutputToWaveFile("$Out\$i.wav", $f); $s.Speak($l); $s.Dispose(); Set-Content "$Out\$i.txt" $l; $i++ }
