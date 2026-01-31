import { GoogleGenAI } from "@google/genai";

/**
 * DATA BASIS
 * - Rice: $5 / kg
 * - Silver: DYNAMIC (Fetched via Gemini Search)
 * - 1 Tael = 2 Dan = 140kg Rice
 * - Song Tael = 40g | Ming/Qing Tael = 37.3g
 */

const RATES = { TWD: 32, HKD: 7.8, USD: 1 };
const RICE_PRICE_USD_KG = 5;
const KG_PER_TAEL = 140;
const KG_PER_PERSON_MONTH = 12.5;

// Default fallback in case search fails (Approx current market)
let GRAM_PRICE_USD = 0.95; 

interface RankInfo {
    grade: string;
    title: string;
    annualTael: number;
    silverUSD: number;
    riceUSD: number;
    peopleFed: number;
}

const RANK_DATA: Record<string, RankInfo[]> = {
    song: [
        { grade: "正一品", title: "三師三公", annualTael: 1392, silverUSD: 12714, riceUSD: 81200, peopleFed: 1299 },
        { grade: "正二品", title: "參知政事", annualTael: 1074, silverUSD: 9809, riceUSD: 62650, peopleFed: 1002 },
        { grade: "正三品", title: "翰林學士", annualTael: 876, silverUSD: 8001, riceUSD: 51100, peopleFed: 818 },
        { grade: "正四品", title: "六部侍郎", annualTael: 672, silverUSD: 6138, riceUSD: 39200, peopleFed: 627 },
        { grade: "正五品", title: "地方知州", annualTael: 537, silverUSD: 4905, riceUSD: 31325, peopleFed: 501 },
        { grade: "正六品", title: "大理寺正", annualTael: 348, silverUSD: 3178, riceUSD: 20300, peopleFed: 325 },
        { grade: "正七品", title: "縣令大人", annualTael: 278, silverUSD: 2539, riceUSD: 16217, peopleFed: 259 },
        { grade: "正八品", title: "縣丞", annualTael: 208, silverUSD: 1900, riceUSD: 12133, peopleFed: 194 },
        { grade: "正九品", title: "主簿", annualTael: 139, silverUSD: 1270, riceUSD: 8108, peopleFed: 130 }
    ],
    ming: [
        { grade: "正一品", title: "太師", annualTael: 522, silverUSD: 4446, riceUSD: 30450, peopleFed: 487 },
        { grade: "正二品", title: "尚書", annualTael: 444, silverUSD: 3781, riceUSD: 25900, peopleFed: 414 },
        { grade: "正三品", title: "侍郎", annualTael: 350, silverUSD: 2981, riceUSD: 20417, peopleFed: 327 },
        { grade: "正四品", title: "僉都御史", annualTael: 225, silverUSD: 1916, riceUSD: 13125, peopleFed: 210 },
        { grade: "正五品", title: "郎中", annualTael: 180, silverUSD: 1533, riceUSD: 10500, peopleFed: 168 },
        { grade: "正六品", title: "主事", annualTael: 150, silverUSD: 1278, riceUSD: 8750, peopleFed: 140 },
        { grade: "正七品", title: "縣令", annualTael: 45, silverUSD: 383, riceUSD: 2625, peopleFed: 42 },
        { grade: "正八品", title: "縣丞", annualTael: 30, silverUSD: 256, riceUSD: 1750, peopleFed: 28 },
        { grade: "正九品", title: "巡檢", annualTael: 18, silverUSD: 153, riceUSD: 1050, peopleFed: 17 }
    ],
    qing: [
        { grade: "正一品", title: "總督", annualTael: 16180, silverUSD: 137785, riceUSD: 943833, peopleFed: 15101 },
        { grade: "正二品", title: "巡撫", annualTael: 13155, silverUSD: 112030, riceUSD: 767375, peopleFed: 12278 },
        { grade: "正三品", title: "按察使", annualTael: 6130, silverUSD: 52205, riceUSD: 357583, peopleFed: 5721 },
        { grade: "正四品", title: "知府", annualTael: 2505, silverUSD: 21333, riceUSD: 146125, peopleFed: 2338 },
        { grade: "正五品", title: "知州", annualTael: 1280, silverUSD: 10900, riceUSD: 74667, peopleFed: 1195 },
        { grade: "正六品", title: "通判", annualTael: 660, silverUSD: 5620, riceUSD: 38500, peopleFed: 616 },
        { grade: "正七品", title: "知縣", annualTael: 1045, silverUSD: 8900, riceUSD: 60958, peopleFed: 975 },
        { grade: "正八品", title: "縣丞", annualTael: 240, silverUSD: 2044, riceUSD: 14000, peopleFed: 224 },
        { grade: "正九品", title: "主簿", annualTael: 133, silverUSD: 1133, riceUSD: 7758, peopleFed: 124 }
    ]
};

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

async function syncSilverPrice() {
    try {
        const response = await ai.models.generateContent({
            model: "gemini-3-pro-preview",
            contents: "What is the current silver price per gram in USD today? Return only a number representing the price per gram. For example: 0.95",
            config: {
                tools: [{ googleSearch: {} }]
            }
        });
        
        const text = response.text || "";
        const matches = text.match(/\d+(\.\d+)?/);
        if (matches) {
            const price = parseFloat(matches[0]);
            if (!isNaN(price) && price > 0 && price < 10) { // Safety check to avoid weird results
                GRAM_PRICE_USD = price;
                console.log("今日同步銀價:", GRAM_PRICE_USD);
                updatePriceUI();
                recalculateRankData();
                return;
            }
        }
        throw new Error("Invalid price format");
    } catch (e) {
        console.error("無法抓取即時銀價:", e);
        updatePriceUI("今日銀價 (預設): $" + GRAM_PRICE_USD + "/g");
    }
}

function updatePriceUI(customText?: string) {
    const priceEl = document.getElementById('live-silver-price');
    if (priceEl) {
        priceEl.innerText = customText || `今日即時銀價: $${GRAM_PRICE_USD.toFixed(2)} USD/g`;
    }
    const disclaimerEl = document.getElementById('disclaimer-silver-price');
    if (disclaimerEl) {
        disclaimerEl.innerText = `● 銀價計算：今日即時銀價 $${GRAM_PRICE_USD.toFixed(2)}/克`;
    }
}

/** 
 * Dynamically update the RANK_DATA based on today's silver price
 * This ensures the table and comparison logic use the fetched price.
 */
function recalculateRankData() {
    for (const dynasty in RANK_DATA) {
        const gPerTael = dynasty === 'song' ? 40 : 37.3;
        const taelPriceSilver = GRAM_PRICE_USD * gPerTael;
        
        RANK_DATA[dynasty] = RANK_DATA[dynasty].map(r => {
            return {
                ...r,
                silverUSD: Math.round(r.annualTael * taelPriceSilver / 12)
            };
        });
    }
}

let currentMode = 'silver';

function calculate(forceDynasty?: string) {
    const salaryInput = document.getElementById('salary') as HTMLInputElement;
    const salary = parseFloat(salaryInput.value);
    const currencyInput = document.querySelector('input[name="currency"]:checked') as HTMLInputElement;
    const currency = currencyInput ? currencyInput.value : 'TWD';
    const dynastyInput = document.querySelector('input[name="dynasty"]:checked') as HTMLInputElement;
    const dynasty = forceDynasty || (dynastyInput ? dynastyInput.value : 'song');
    
    if (isNaN(salary) || salary <= 0) {
        alert('請輸入有效的現代月薪！');
        return;
    }

    const modernUSD = salary / RATES[currency as keyof typeof RATES];
    const modeKey = currentMode === 'rice' ? 'riceUSD' : 'silverUSD';

    // Update Dynasty Buttons with preview ranks
    const dynasties = ['song', 'ming', 'qing'];
    dynasties.forEach(d => {
        const dRanks = RANK_DATA[d];
        let dRank = { grade: "不入流", title: "打工人" };
        for (const r of dRanks) {
            if (modernUSD >= r[modeKey]) {
                dRank = { grade: r.grade, title: r.title };
                break;
            }
        }
        const btn = document.querySelector(`.dynasty-switch-btn[data-target="${d}"]`) as HTMLElement;
        const dName = { song: '大宋', ming: '大明', qing: '大清' }[d as 'song'|'ming'|'qing'];
        if (btn) {
            btn.innerText = `${dName}：${dRank.grade}`;
            if (d === dynasty) {
                btn.classList.add('active-dynasty-btn');
            } else {
                btn.classList.remove('active-dynasty-btn');
            }
        }
    });

    const ranks = RANK_DATA[dynasty];
    
    // Determine User Rank for the selected dynasty
    let userRank = { grade: "不入流", title: "打工人" };
    for (const r of ranks) {
        if (modernUSD >= r[modeKey]) {
            userRank = { grade: r.grade, title: r.title };
            break;
        }
    }

    // Calculations
    const gPerTael = dynasty === 'song' ? 40 : 37.3;
    const taelPriceSilver = GRAM_PRICE_USD * gPerTael;
    const taelPriceRice = KG_PER_TAEL * RICE_PRICE_USD_KG; // $700

    const equivalentTaels = currentMode === 'rice' ? modernUSD / taelPriceRice : modernUSD / taelPriceSilver;
    const annualTaelUser = Math.round(equivalentTaels * 12);
    const riceKg = Math.round(equivalentTaels * KG_PER_TAEL);
    const peopleFed = Math.round(riceKg / KG_PER_PERSON_MONTH);

    // Update Result UI
    document.getElementById('input-section')?.classList.add('hidden');
    document.getElementById('result-section')?.classList.remove('hidden');
    
    (document.getElementById('result-rank-name') as HTMLElement).innerText = `${userRank.grade}：${userRank.title}`;
    (document.getElementById('result-equivalent') as HTMLElement).innerText = `你的現代俸祿相當於 ${Math.round(equivalentTaels).toLocaleString()} 兩白銀`;
    (document.getElementById('silver-icon') as HTMLElement).innerText = equivalentTaels > 50 ? "🥈💰" : "🥈";
    
    (document.getElementById('rice-amount') as HTMLElement).innerText = `${riceKg.toLocaleString()} kg`;
    (document.getElementById('people-fed') as HTMLElement).innerText = `${peopleFed.toLocaleString()} 人`;
    
    const badge = document.getElementById('result-rank-badge') as HTMLElement;
    if (userRank.grade.match(/[一二三]品/)) badge.innerText = "聖眷優渥";
    else if (userRank.grade === "不入流") badge.innerText = "草根流民";
    else badge.innerText = "朝廷命官";

    // Show/Hide Qing specific notes
    const qingHistory = document.getElementById('history-section-qing');
    if (dynasty === 'qing') {
        qingHistory?.classList.remove('hidden');
    } else {
        qingHistory?.classList.add('hidden');
    }

    // Table Generation
    const tableBody = document.getElementById('rank-table-body') as HTMLElement;
    tableBody.innerHTML = "";
    const dynName = { song: '大宋', ming: '大明', qing: '大清' }[dynasty as 'song'|'ming'|'qing'];
    (document.getElementById('dynasty-table-title') as HTMLElement).innerText = dynName;
    (document.getElementById('table-head-value') as HTMLElement).innerText = currentMode === 'rice' ? '米購月薪 (USD)' : '銀價月薪 (USD)';

    let inserted = false;
    ranks.forEach(r => {
        if (!inserted && modernUSD >= r[modeKey]) {
            tableBody.innerHTML += `
                <tr class="user-row">
                    <td class="p-2">▶ 閣下</td>
                    <td class="p-2">打工人</td>
                    <td class="p-2">${annualTaelUser.toLocaleString()}兩</td>
                    <td class="p-2">$${Math.round(modernUSD).toLocaleString()}</td>
                    <td class="p-2">${peopleFed.toLocaleString()}人</td>
                </tr>
            `;
            inserted = true;
        }
        tableBody.innerHTML += `
            <tr class="rank-table-row">
                <td class="p-2">${r.grade}</td>
                <td class="p-2">${r.title}</td>
                <td class="p-2">${r.annualTael.toLocaleString()}兩</td>
                <td class="p-2">$${Math.round(r[modeKey]).toLocaleString()}</td>
                <td class="p-2">${r.peopleFed.toLocaleString()}人</td>
            </tr>
        `;
    });
    
    if (!inserted) {
         tableBody.innerHTML += `
                <tr class="user-row">
                    <td class="p-2">▶ 閣下</td>
                    <td class="p-2">打工人</td>
                    <td class="p-2">${annualTaelUser.toLocaleString()}兩</td>
                    <td class="p-2">$${Math.round(modernUSD).toLocaleString()}</td>
                    <td class="p-2">${peopleFed.toLocaleString()}人</td>
                </tr>
            `;
    }

    // Share Message
    (document.getElementById('ig-text') as HTMLTextAreaElement).value = 
        `我原來是${dynName}的【${userRank.grade} ${userRank.title}】，回到過去我可以養${peopleFed}人！今日銀價運算：$${GRAM_PRICE_USD.toFixed(2)}/g @etv7th #你有常識嗎 #薪資比較`;

    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Event Listeners
document.getElementById('mode-silver')?.addEventListener('click', () => {
    currentMode = 'silver';
    document.getElementById('mode-silver')?.classList.add('mode-btn-active');
    document.getElementById('mode-silver')?.classList.remove('bg-white', 'text-red-800');
    document.getElementById('mode-rice')?.classList.remove('mode-btn-active');
    document.getElementById('mode-rice')?.classList.add('bg-white', 'text-red-800');
});

document.getElementById('mode-rice')?.addEventListener('click', () => {
    currentMode = 'rice';
    document.getElementById('mode-rice')?.classList.add('mode-btn-active');
    document.getElementById('mode-rice')?.classList.remove('bg-white', 'text-red-800');
    document.getElementById('mode-silver')?.classList.remove('mode-btn-active');
    document.getElementById('mode-silver')?.classList.add('bg-white', 'text-red-800');
});

document.getElementById('calculate-btn')?.addEventListener('click', () => calculate());

document.querySelectorAll('.dynasty-switch-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        const dyn = (e.currentTarget as HTMLElement).getAttribute('data-target');
        if (dyn) calculate(dyn);
    });
});

document.getElementById('back-to-home-btn')?.addEventListener('click', () => {
    document.getElementById('result-section')?.classList.add('hidden');
    document.getElementById('input-section')?.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
});

document.getElementById('copy-text-btn')?.addEventListener('click', () => {
    const txt = document.getElementById('ig-text') as HTMLTextAreaElement;
    txt.select();
    document.execCommand('copy');
    const btn = document.getElementById('copy-text-btn') as HTMLButtonElement;
    btn.innerText = "✅ 已複製！";
    setTimeout(() => btn.innerText = "一鍵複製結果", 2000);
});

// Initialization
syncSilverPrice();
