<div align="center">

# dsh-forge-gitee

**DSH 0.4.x के लिए Gitee (gitee.com, API v5) फ़ोर्ज प्रदाता प्लगइन**

DSH 0.4.x · v0.1.7 · Forge Provider · शून्य रनटाइम निर्भरता

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · **हिन्दी** · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

`dsh-forge-gitee` (Cordis ID: `perrylink-forge-gitee`) DSH 0.4.x के `ctx.forge` के लिए Gitee (`gitee.com`, REST API v5) प्रदाता है। यह PR पठन, जाँच, diff, फ़ाइल लुकअप, `markReady` और `merge` समर्थित करता है, तथा API v5 द्वारा समर्थित न होने वाले वैकल्पिक हुक के लिए स्पष्ट `unsupported` लौटाता है।

## मुख्य क्षमताएँ

- **संपूर्ण `ForgeProvider` सतह**: सभी आवश्यक PR पठन, diff, फ़ाइल, `markReady` और `merge` विधियाँ लागू करता है।
- **समर्थित वैकल्पिक विस्तार**: `readDescription`, `fetchChecks` और `snapshotBatchSize` प्रदान करता है।
- **स्पष्ट क्षमता सीमाएँ**: `viewer`, समीक्षा लेखन, `commits/compare`, `viewed` और `activity` जानबूझकर छोड़े गए हैं ताकि `unsupported` स्पष्ट दिखे।
- **टोकन सुरक्षा और प्रमाणीकरण**: `query` (डिफ़ॉल्ट) और `bearer` मोड समर्थित हैं; `GITEE_TOKEN` लॉग व त्रुटियों से स्वतः छिपाया जाता है।

## एकीकरण सतह

| स्तर | समर्थित विधियाँ | विवरण |
| --- | --- | --- |
| निर्देशांक पार्सिंग | `repositoryFromRemote`, `changeRequestFromUrl`, `changeRequestUrl` | `gitee.com` रिमोट और PR लिंक पार्स करता है। |
| PR पठन व फ़ाइलें | `fetch`, `findByHead`, `readiness`, `diff`, `fileText`, `fileUrl` | PR स्थिति, मर्ज तैयारी, diff और फ़ाइलें पढ़ता है। |
| PR लेखन | `markReady`, `merge` | ड्राफ़्ट सक्रिय करता है और `merge` / `squash` / `rebase` चलाता है। |
| वैकल्पिक विस्तार | `readDescription`, `fetchChecks`, `snapshotBatchSize` | PR विवरण, जाँच और बैच आकार देता है। |

## इंस्टॉलेशन

आवश्यकताएँ: DSH `>=0.3.0-rc.4 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`, Node.js `^24.22.3 || >=26.13.1` (शुद्ध ESM, कोई रनटाइम निर्भरता नहीं)।

```bash
dsh plugin --profile <name> add dsh-forge-gitee
```

अपने Gitee टोकन को `GITEE_TOKEN` में सेट करें; यदि `ctx.forge` सक्रिय नहीं है तो `cordis.forge-registry.patch.yml` भी सक्षम करें।

## कॉन्फ़िगरेशन

| कुंजी | डिफ़ॉल्ट | विवरण |
| --- | --- | --- |
| `hosts` | `["gitee.com"]` | स्वीकृत Gitee होस्ट सूची। |
| `tokenEnv` | `"GITEE_TOKEN"` | Gitee टोकन रखने वाले पर्यावरण चर का नाम। |
| `authMode` | `"query"` | प्रमाणीकरण मोड: `"query"` या `"bearer"`। |
| `apiBaseUrl` | `undefined` | परीक्षण या गेटवे हेतु कस्टम REST API बेस URL। |
| `timeoutMs` | `15000` | प्रति अनुरोध HTTP टाइमआउट (मिलीसेकंड)। |

अतिरिक्त सीमा व कैश विकल्प [docs/configuration.md](docs/configuration.md) में देखें।

## सुरक्षा और गोपनीयता

- **टोकन छिपाव**: त्रुटि संदेशों और निदान लॉग से टोकन स्वतः हटा दिए जाते हैं।
- **जानबूझकर छोड़े गए हुक**: API v5 से मेल न खाने वाले वैकल्पिक हुक स्पष्ट `unsupported` लौटाते हैं।
- **सत्यापन सीमा**: स्थानीय मॉक HTTP और वास्तविक `ForgeService` परीक्षण उत्तीर्ण हैं; लाइव `gitee.com` लेखन अभी शेष है।

## दस्तावेज़ और लाइसेंस

- चीनी मार्केट विवरण: [docs/MARKET-zh.md](docs/MARKET-zh.md)
- अंग्रेज़ी मार्केट विवरण: [docs/MARKET-en.md](docs/MARKET-en.md)
- स्क्रीनशॉट स्टोरीबोर्ड: [docs/SCREENSHOT-STORYBOARD.md](docs/SCREENSHOT-STORYBOARD.md)
- विस्तृत कॉन्फ़िगरेशन और परिवार: [docs/configuration.md](docs/configuration.md) · [docs/family.md](docs/family.md)
- लाइसेंस: Apache-2.0, [LICENSE](LICENSE) देखें
