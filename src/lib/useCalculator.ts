/* =========================================================
   HOOK CENTRAL DA CALCULADORA
   Junta o estado do formulário (form.ts), as Configurações da loja, o
   resultado ao vivo (calc.ts) e "Meus orçamentos".
   ========================================================= */

import { t, type Idioma } from "./i18n";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { PRO_COSTS, type ProCostId } from "./data";
import type { Mesa } from "./fatiador";
import { sanitizeDecimal,
  calculate, pctDemais, getProgressItems, proFieldId, proToggleId, resolveDerived, validateAll, type Mode, type StoreSettings, usarMoeda } from "./calc";
import { formReducer, initialFormState, type SavedFormState } from "./form";
import {
  CUSTOS_DE_COSTUME, KEYS, budgetEntry, loadCustomPrinter, loadCustos, loadHistory, loadMode, loadStoreLogo, loadStoreSettings, newBudgetId, remove,
  saveCusto, saveCustomPrinter, saveStoreLogo, saveStoreSettings, storeHistory, track, write, type SavedBudget,
} from "./storage";

export type Toast = { text: string; at: number } | null;

export function useCalculator(idioma: Idioma = "pt-BR") {
  const [settings, setSettings] = useState<StoreSettings>(() => loadStoreSettings());
  // a moeda vale para toda a formatação (tela, WhatsApp e PDF) a partir deste render
  usarMoeda(settings.currency);
  const [storeLogo, setStoreLogoState] = useState<string | null>(() => loadStoreLogo());
  // foto da peça pro PDF do cliente: só na memória (some ao trocar de orçamento)
  const [productPhoto, setProductPhoto] = useState<string | null>(null);
  const [state, dispatch] = useReducer(formReducer, undefined, () =>
    initialFormState(loadStoreSettings(), loadMode(), loadCustomPrinter()));
  const [history, setHistory] = useState<SavedBudget[]>(() => loadHistory());
  const [budgetId, setBudgetId] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast>(null);
  const restoring = useRef(false);

  const showToast = useCallback((text: string) => setToast({ text, at: Date.now() }), []);

  // avisos vindos do reducer (ex.: taxa de marketplace desligada)
  useEffect(() => { if (state.notice) setToast(state.notice); }, [state.notice]);

  // cada abertura é um cálculo novo: limpa o rascunho das versões antigas
  useEffect(() => { remove(KEYS.legacyDraft); }, []);

  useEffect(() => { write(KEYS.mode, state.mode); }, [state.mode]);

  const { customPrinterPower, customPrinterPrice } = state.values;
  const firstPrinterSave = useRef(true);
  useEffect(() => {
    if (firstPrinterSave.current) { firstPrinterSave.current = false; return; }
    saveCustomPrinter(String(customPrinterPower ?? ""), String(customPrinterPrice ?? ""));
  }, [customPrinterPower, customPrinterPrice]);

  // valores com as taxas de marketplace resolvidas (o que a V3 mostrava nos campos)
  const resolved = useMemo(
    () => resolveDerived(state.values, state.mode, settings, state.shopeeTier, state.meliTier),
    [state.values, state.mode, settings, state.shopeeTier, state.meliTier],
  );
  // idioma nas dependências: o resultado e os itens de progresso trazem textos traduzidos
  const validation = useMemo(() => validateAll(resolved, state.mode), [resolved, state.mode]);
  // Orçamento completo (todos os campos ligados preenchidos), igual à V3.
  const fullResult = useMemo(
    () => calculate(state.values, state.mode, settings, state.shopeeTier, state.meliTier),
    [state.values, state.mode, settings, state.shopeeTier, state.meliTier, idioma],
  );
  // Custos PRO ligados mas ainda sem valor. Enquanto houver algum, o preço
  // continua na tela calculado sem eles (como se estivessem desligados), mas
  // o orçamento fica "incompleto": nada é enviado nem salvo até preencher.
  const pendingPro = useMemo(() => {
    if (state.mode !== "profissional" || validation.printTimeZero || validation.marginInvalid) return [];
    if (validation.invalid.some((id) => !PRO_COSTS.some((c) => proFieldId(c.id) === id))) return [];
    return PRO_COSTS.filter((c) => validation.invalid.includes(proFieldId(c.id)));
  }, [state.mode, validation]);
  const result = useMemo(() => {
    if (fullResult || !pendingPro.length) return fullResult;
    const values = { ...state.values };
    pendingPro.forEach((c) => { values[proToggleId(c.id)] = false; });
    return calculate(values, state.mode, settings, state.shopeeTier, state.meliTier);
  }, [fullResult, pendingPro, state.values, state.mode, settings, state.shopeeTier, state.meliTier, idioma]);
  const complete = !!fullResult;
  const demais = pctDemais(state.values, state.mode, state.shopeeTier, state.meliTier);
  const progress = useMemo(() => getProgressItems(resolved, state.mode), [resolved, state.mode, idioma]);

  const captureState = useCallback((): SavedFormState => {
    const values = { ...state.values };
    delete values.proShopee;
    delete values.proMeli;
    return { mode: state.mode, values, shopeeTier: state.shopeeTier, meliTier: state.meliTier };
  }, [state]);

  // ---------------------------------------------------------
  // MEUS ORÇAMENTOS
  // ---------------------------------------------------------
  const persistHistory = useCallback((list: SavedBudget[]) => {
    storeHistory(list);
    setHistory(loadHistory());
  }, []);

  const saveBudget = useCallback(({ silent = false } = {}) => {
    if (!result || !complete) return;
    const isNew = !budgetId;
    const id = budgetId || newBudgetId();
    const entry = budgetEntry(id, result, captureState());
    const list = loadHistory();
    const index = list.findIndex((b) => b.id === id);
    if (index >= 0) list[index] = entry; else list.unshift(entry);
    persistHistory(list);
    setBudgetId(id);
    if (!silent) showToast(isNew ? t("Salvo em Meus orçamentos.") : t("Orçamento atualizado."));
  }, [result, complete, budgetId, captureState, persistHistory, showToast, idioma]);

  // orçamento já salvo: cada recálculo mantém o salvo atualizado
  useEffect(() => {
    if (!budgetId || !result || !complete || restoring.current) return;
    const timer = setTimeout(() => saveBudget({ silent: true }), 400);
    return () => clearTimeout(timer);
  }, [result]);

  const openBudget = useCallback((id: string) => {
    const entry = loadHistory().find((b) => b.id === id);
    if (!entry) return;
    restoring.current = true;
    dispatch({ type: "restore", snapshot: entry.state, settings });
    setBudgetId(entry.id);
    setProductPhoto(null);
    setTimeout(() => { restoring.current = false; }, 0);
    showToast(t("“{nome}” aberto. Edite à vontade.", { nome: entry.name }));
  }, [settings, showToast, idioma]);

  const deleteBudget = useCallback((id: string) => {
    persistHistory(loadHistory().filter((b) => b.id !== id));
    if (budgetId === id) setBudgetId(null);
  }, [budgetId, persistHistory]);

  // "Limpar tudo" apaga na hora, mas dá pra desfazer por alguns segundos
  const [clearedBackup, setClearedBackup] = useState<{ list: SavedBudget[]; budgetId: string | null } | null>(null);
  const clearTimer = useRef<number | undefined>(undefined);
  const clearHistory = useCallback(() => {
    const list = loadHistory();
    if (!list.length) return;
    setClearedBackup({ list, budgetId });
    persistHistory([]);
    setBudgetId(null);
    window.clearTimeout(clearTimer.current);
    clearTimer.current = window.setTimeout(() => setClearedBackup(null), 8000);
  }, [budgetId, persistHistory]);
  const undoClearHistory = useCallback(() => {
    if (!clearedBackup) return;
    persistHistory(clearedBackup.list);
    if (clearedBackup.budgetId) setBudgetId(clearedBackup.budgetId);
    setClearedBackup(null);
    window.clearTimeout(clearTimer.current);
  }, [clearedBackup, persistHistory]);
  const forgetClearedBackup = useCallback(() => {
    setClearedBackup(null);
    window.clearTimeout(clearTimer.current);
  }, []);

  // ---------------------------------------------------------
  // AÇÕES
  // ---------------------------------------------------------
  const set = useCallback((id: string, value: string | boolean) => {
    dispatch({ type: "set", id, value });
    const custo = CUSTOS_DE_COSTUME.find((c) => proFieldId(c) === id);
    if (custo) saveCusto(custo, sanitizeDecimal(String(value)));
  }, []);
  const toggle = useCallback((cost: ProCostId, on: boolean) => dispatch({ type: "toggle", cost, on, settings, costume: loadCustos()[cost] }), [settings]);
  const setMode = useCallback((mode: Mode) => {
    dispatch({ type: "mode", mode });
    track("modo_alterado", { modo: mode });
  }, []);

  /** Clique em "Calcular": mostra os erros e devolve o primeiro campo com problema. */
  const submit = useCallback(() => {
    const ids = [...validation.invalid];
    if (validation.printTimeZero) ids.push("printTime");
    if (validation.marginInvalid) ids.push("margin");
    dispatch({ type: "showErrors", ids });
    // só o nome do campo que faltou, nunca o que foi digitado
    if (validation.first) track("calculo_incompleto", { modo: state.mode, opcao: validation.first });
    else track("calculo_feito", { modo: state.mode });
    return validation.first;
  }, [validation, state.mode]);

  const clearAll = useCallback(() => {
    setBudgetId(null);
    setProductPhoto(null);
    dispatch({ type: "clear", settings });
  }, [settings]);

  const fillExample = useCallback(() => {
    setBudgetId(null);
    setProductPhoto(null);
    dispatch({ type: "example", settings });
    track("exemplo_usado");
    showToast(t("Exemplo preenchido. Troque pelos dados da sua peça."));
  }, [settings, showToast, idioma]);

  const updateSettings = useCallback((next: StoreSettings | null) => {
    if (next) {
      saveStoreSettings(next);
      setSettings(next);
      dispatch({ type: "applySettings", settings: next, onlyIfEmpty: true });
    } else {
      remove(KEYS.settings);
      remove(KEYS.custos);
      setSettings(loadStoreSettings());
    }
  }, []);

  /** Salva (ou remove) o logo da loja. Devolve false se o aparelho não tiver espaço. */
  const updateStoreLogo = useCallback((dataUrl: string | null) => {
    saveStoreLogo(dataUrl);
    const saved = loadStoreLogo();
    setStoreLogoState(saved);
    return dataUrl === null || saved === dataUrl;
  }, []);

  /** O aparelho recebeu dados da conta: relê tudo. Orçamento em andamento não é mexido, só completa campo vazio. */
  const recarregar = useCallback(() => {
    const s = loadStoreSettings(), p = loadCustomPrinter();
    setSettings(s);
    setStoreLogoState(loadStoreLogo());
    setHistory(loadHistory());
    const v = state.values;
    if (p.power && !String(v.customPrinterPower ?? "").trim()) dispatch({ type: "set", id: "customPrinterPower", value: p.power });
    if (p.price && !String(v.customPrinterPrice ?? "").trim()) dispatch({ type: "set", id: "customPrinterPrice", value: p.price });
    const intocado = !budgetId && ["jobName", "materialSelect", "printHours", "printMinutes", "printGrams"].every((id) => !String(v[id] ?? "").trim());
    dispatch(intocado ? { type: "clear", settings: s } : { type: "applySettings", settings: s, onlyIfEmpty: true });
  }, [state.values, budgetId]);

  return {
    recarregar,
    storeLogo, updateStoreLogo, productPhoto, setProductPhoto,
    state, resolved, validation, result, complete, pendingPro, demais, progress, settings, history, budgetId, toast, clearedBackup,
    set, toggle, setMode, submit, clearAll, fillExample, updateSettings,
    applySliced: (plate: Mesa) => dispatch({ type: "sliced", plate }),
    setShopeeTier: (tier: typeof state.shopeeTier) => dispatch({ type: "shopeeTier", tier }),
    setMeliTier: (tier: typeof state.meliTier) => dispatch({ type: "meliTier", tier }),
    saveBudget, openBudget, deleteBudget, clearHistory, undoClearHistory, forgetClearedBackup, showToast,
  };
}

export type Calculator = ReturnType<typeof useCalculator>;
