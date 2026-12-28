# Memory-Backed vs. Memory-Free Feedback Benchmark

Generated: `2026-12-28T17:10:34.296775+00:00` | Provider: `openrouter` | Model: `nvidia/nemotron-3.5-super-vl:free`

> **Disclosure:** Uses paired seeded synthetic assessment payloads (isolated temp SQLite DB) to isolate the effect of committed learner memory on live Feedback Layer (`FL`) outputs. Not human learner validation.

| Scenario | Locale | Mode | Fallback | Refs | Honors Lang | Mentions Goal | Mentions History | Tokens | Latency (ms) | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `en_integrity_hindi_goal` | `en-US` | `memory_backed` | no | 3 | yes | yes | yes | 1591 | 7353.2 | 0 |
| `en_integrity_hindi_goal` | `en-US` | `no_memory` | no | 0 | no | yes | no | 888 | 5119.1 | 0 |
| `ko_mannaseo_pacing_goal` | `ko-KR` | `memory_backed` | no | 3 | yes | yes | yes | 1328 | 4138.2 | 0 |
| `ko_mannaseo_pacing_goal` | `ko-KR` | `no_memory` | no | 0 | yes | no | no | 734 | 8850.4 | 0 |
| `hi_ucharan_pronunciation_goal` | `hi-IN` | `memory_backed` | no | 3 | no | yes | yes | 1515 | 4348.4 | 0 |
| `hi_ucharan_pronunciation_goal` | `hi-IN` | `no_memory` | no | 0 | no | yes | no | 1013 | 5339.6 | 0 |

## Sample Outputs

### `en_integrity_hindi_goal` (`en-US`)
- **`memory_backed`**: आपने वाक्य "Clear communication builds integrity and lasting trust." को पूरी तरह से बोला। समग्र सटीकता 87.6%, प्रवाह 82%, और उच्चारण 85.4% रहा। शब्द "integrity" की सटीकता 61% रही और इसे गलत उच्चारण चिह्नित किया गया, जो पिछले सत्रों में भी कम सटीकता का पैटर्न द
- **`no_memory`**: You spoke clearly and completed the full sentence with strong audio quality. Your overall accuracy was 87.6% and fluency 82.0%. The word "integrity" was the main area to improve, with 61.0% accuracy flagged as a mispronunciation. Other words such as "Clear," "

### `ko_mannaseo_pacing_goal` (`ko-KR`)
- **`memory_backed`**: You completed the full Korean sentence '안녕하세요 만나서 반갑습니다.' with strong overall accuracy (83%) and completeness (100%). Audio quality was good (SNR 31.2 dB, ASR confidence 0.96). The word '만나서' needs attention: accuracy was 64% with a mispronunciation flag, and 
- **`no_memory`**: 전체적으로 문장을 잘 읽으셨습니다. '안녕하세요'와 '반갑습니다'는 정확도가 높았으나, '만나서' 부분에서 발음 오류가 있어 정확도가 상대적으로 낮았습니다. 녹음 품질은 양호하며, 인식 신뢰도도 높습니다.

### `hi_ucharan_pronunciation_goal` (`hi-IN`)
- **`memory_backed`**: Good effort! Your overall pronunciation accuracy is 87.6% and fluency is 84.0%. Most words were clear, but 'उच्चारण' needs more practice (59.0% accuracy). This matches your goal to focus on pronunciation and a recurring pattern seen earlier. Since phoneme labe
- **`no_memory`**: आपने वाक्य "स्पष्ट उच्चारण अभ्यास से बेहतर होता है।" स्पष्टता से पढ़ा। समग्र सटीकता 87.6%, प्रवाह 84%, पूर्णता 100% और उच्चारण 86.1% रहा। शब्द "उच्चारण" में सुधार की गुंजाइश है (सटीकता 59%, त्रुटि प्रकार: Mispronunciation)। शेष शब्द अच्छे से बोले गए। ऑडियो गुण
