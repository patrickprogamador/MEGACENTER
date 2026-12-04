import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

const WHATSAPP_NUMBER = '553138526503';
const CART_STORAGE_KEY = 'mc_cart_v1';
const CATEGORY_STORAGE_KEY = 'mc_catalog_category_v1';

function loadCategoryFromStorage() {
  try {
    return sessionStorage.getItem(CATEGORY_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function saveCategoryToStorage(categoryId) {
  try {
    if (categoryId) {
      sessionStorage.setItem(CATEGORY_STORAGE_KEY, categoryId);
    } else {
      sessionStorage.removeItem(CATEGORY_STORAGE_KEY);
    }
  } catch {}
}

const state = {
  catalog: { shippingEnabled: true, maxItemQty: 10, categories: [] },
  selectedCategoryId: loadCategoryFromStorage(),
  productsById: new Map(),
  categoryById: new Map(),
  cardSelectedSizes: new Map(),
  cart: [], // [{ productId, size, quantity }] - NUNCA salva preço!
  cartShipping: null,
  modal: {
    productId: null,
    photoIndex: 0,
    size: '',
    quantity: 1,
    shippingOptions: [],
    selectedShipping: null
  },
  viewer: {
    zoom: 1,
    panX: 0,
    panY: 0,
    activeIndex: 0,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    basePanX: 0,
    basePanY: 0,
    lastOpener: null
  },
  lenis: null
};

const els = {
  siteHeader: document.getElementById('siteHeader'),
  navToggle: document.getElementById('navToggle'),
  mobileDrawer: document.getElementById('mobileDrawer'),
  drawerClose: document.getElementById('drawerClose'),
  categoryFilterBar: document.getElementById('categoryFilterBar'),
  categoryFilterGroup: document.getElementById('categoryFilterGroup'),
  catalogCategories: document.getElementById('catalogCategories'),
  catalogStatus: document.getElementById('catalogStatus'),
  openCartBtn: document.getElementById('openCartBtn'),
  cartBadge: document.getElementById('cartBadge'),
  productModal: document.getElementById('productModal'),
  productModalBody: document.getElementById('productModalBody'),
  closeProductModalBtn: document.getElementById('closeProductModalBtn'),
  modalProdCategory: document.getElementById('modalProdCategory'),
  modalMediaTrigger: document.getElementById('modalMediaTrigger'),
  modalProdImg: document.getElementById('modalProdImg'),
  modalMediaEmpty: document.getElementById('modalMediaEmpty'),
  modalPhotoThumbs: document.getElementById('modalPhotoThumbs'),
  photoViewer: document.getElementById('photoViewer'),
  viewerTrack: document.getElementById('viewerTrack'),
  viewerCloseBtn: document.getElementById('viewerCloseBtn'),
  viewerZoomInBtn: document.getElementById('viewerZoomInBtn'),
  viewerZoomOutBtn: document.getElementById('viewerZoomOutBtn'),
  modalProdName: document.getElementById('modalProdName'),
  modalProdPrice: document.getElementById('modalProdPrice'),
  modalProdDesc: document.getElementById('modalProdDesc'),
  modalSizesWrap: document.getElementById('modalSizesWrap'),
  modalSizeHint: document.getElementById('modalSizeHint'),
  modalQtyMinus: document.getElementById('modalQtyMinus'),
  modalQtyValue: document.getElementById('modalQtyValue'),
  modalQtyPlus: document.getElementById('modalQtyPlus'),
  modalShippingBlock: document.getElementById('modalShippingBlock'),
  modalCepInput: document.getElementById('modalCepInput'),
  modalCalcShipBtn: document.getElementById('modalCalcShipBtn'),
  modalShipResults: document.getElementById('modalShipResults'),
  modalAddCartBtn: document.getElementById('modalAddCartBtn'),
  modalBuyNowBtn: document.getElementById('modalBuyNowBtn'),
  cartModal: document.getElementById('cartModal'),
  closeCartModalBtn: document.getElementById('closeCartModalBtn'),
  cartItemsList: document.getElementById('cartItemsList'),
  cartShippingBlock: document.getElementById('cartShippingBlock'),
  cartCepInput: document.getElementById('cartCepInput'),
  cartCalcShipBtn: document.getElementById('cartCalcShipBtn'),
  cartShipResults: document.getElementById('cartShipResults'),
  cartObsBlock: document.getElementById('cartObsBlock'),
  cartNoteInput: document.getElementById('cartNoteInput'),
  cartTotalsBlock: document.getElementById('cartTotalsBlock'),
  cartSubtotalVal: document.getElementById('cartSubtotalVal'),
  cartShipLine: document.getElementById('cartShipLine'),
  cartShipVal: document.getElementById('cartShipVal'),
  cartGrandVal: document.getElementById('cartGrandVal'),
  cartClearBtn: document.getElementById('cartClearBtn'),
  cartFinishBtn: document.getElementById('cartFinishBtn'),
  toast: document.getElementById('toast')
};

function formatBRL(cents) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function maskCep(value) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 8);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

let toastTimer = null;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 3000);
}

function loadCartFromStorage() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((it) => it && typeof it.productId === 'string' && typeof it.size === 'string')
      .map((it) => ({
        productId: it.productId,
        size: it.size,
        quantity: Math.max(1, Math.min(99, Number.parseInt(it.quantity, 10) || 1))
      }));
  } catch {
    return [];
  }
}

function saveCartToStorage() {
  // Guarda apenas identificador, tamanho e quantidade. Nunca preço.
  const minimal = state.cart.map((it) => ({
    productId: it.productId,
    size: it.size,
    quantity: it.quantity
  }));
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(minimal));
  updateCartBadge();
}

function reconcileCartWithCatalog() {
  if (!state.productsById.size) {
    updateCartBadge();
    return;
  }
  state.cart = state.cart.filter((item) => {
    const prod = state.productsById.get(item.productId);
    if (!prod) return false;
    const sizeObj = (prod.sizes || []).find((s) => s.label === item.size && s.inStock);
    if (!sizeObj) return false;
    item.quantity = Math.min(item.quantity, prod.maxQty || state.catalog.maxItemQty || 10);
    return true;
  });
  saveCartToStorage();
}

function updateCartBadge() {
  const totalCount = state.cart.reduce((acc, it) => acc + it.quantity, 0);
  els.cartBadge.textContent = String(totalCount);
  els.cartBadge.hidden = totalCount === 0;
}

function openWhatsAppUrl(text) {
  const safeText = String(text || '').slice(0, 1800);
  const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(safeText)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

function addToCart(productId, size, quantity) {
  const prod = state.productsById.get(productId);
  if (!prod) return;
  const maxQ = prod.maxQty || state.catalog.maxItemQty || 10;
  const existing = state.cart.find((it) => it.productId === productId && it.size === size);
  if (existing) {
    existing.quantity = Math.min(maxQ, existing.quantity + quantity);
  } else {
    state.cart.push({ productId, size, quantity: Math.min(maxQ, quantity) });
  }
  state.cartShipping = null;
  saveCartToStorage();
  showToast('Peça adicionada ao pedido.');
}

function buildSingleBuyMessage(prod, size, qty, shippingOpt) {
  const cat = state.categoryById.get(prod.categoryId);
  const unitPrice = formatBRL(prod.priceCents);
  const subtotalCents = prod.priceCents * qty;
  const totalCents = subtotalCents + (shippingOpt ? shippingOpt.priceCents : 0);

  const lines = [
    'Olá, Mega Center! Quero comprar esta peça:',
    `- Peça: ${prod.name}`,
    `- Categoria: ${cat ? cat.name : ''}`,
    `- Tamanho: ${size}`,
    `- Quantidade: ${qty}`,
    `- Valor unitário: ${unitPrice}`
  ];

  if (shippingOpt) {
    lines.push(
      `- Frete (${shippingOpt.name}): ${formatBRL(shippingOpt.priceCents)} (${shippingOpt.days} dia(s) úteis)`
    );
  } else if (!state.catalog.shippingEnabled) {
    lines.push('- Entrega: Retirada na loja');
  }

  lines.push(`- Total informativo: ${formatBRL(totalCents)}`);
  lines.push('A confirmação final é feita pela loja.');
  return lines.join('\n');
}

function lockBackgroundScroll(lock) {
  if (lock) {
    document.body.style.overflow = 'hidden';
    if (state.lenis) state.lenis.stop();
  } else {
    document.body.style.overflow = '';
    if (state.lenis) state.lenis.start();
  }
}

/* Modal da Peça — atualizações in-place sem resetar scroll ou remontar */
function renderModalSizeButtons(prod) {
  els.modalSizesWrap.innerHTML = '';
  (prod.sizes || []).forEach((sz) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `size-btn${state.modal.size === sz.label ? ' is-selected' : ''}`;
    btn.textContent = sz.label;
    btn.disabled = !sz.inStock;
    btn.addEventListener('click', () => {
      state.modal.size = sz.label;
      els.modalSizeHint.hidden = true;
      els.modalSizesWrap.querySelectorAll('.size-btn').forEach((b) => {
        b.classList.toggle('is-selected', b.textContent === sz.label);
      });
    });
    els.modalSizesWrap.appendChild(btn);
  });
}

function updateModalQuantityView(prod) {
  const maxQ = prod.maxQty || state.catalog.maxItemQty || 10;
  state.modal.quantity = Math.max(1, Math.min(maxQ, state.modal.quantity));
  els.modalQtyValue.textContent = String(state.modal.quantity);
  els.modalQtyMinus.disabled = state.modal.quantity <= 1;
  els.modalQtyPlus.disabled = state.modal.quantity >= maxQ;
}

function renderModalShippingResults() {
  const opts = state.modal.shippingOptions;
  els.modalShipResults.innerHTML = '';
  if (!opts || !opts.length) {
    els.modalShipResults.hidden = true;
    return;
  }
  els.modalShipResults.hidden = false;

  opts.forEach((opt) => {
    const label = document.createElement('label');
    const selected = state.modal.selectedShipping?.code === opt.code;
    label.className = `ship-option${selected ? ' is-selected' : ''}`;

    const left = document.createElement('span');
    left.textContent = `${opt.name} — ${opt.days} dia(s) úteis`;
    const right = document.createElement('strong');
    right.textContent = formatBRL(opt.priceCents);

    label.append(left, right);
    label.addEventListener('click', () => {
      state.modal.selectedShipping = opt;
      els.modalShipResults.querySelectorAll('.ship-option').forEach((el, idx) => {
        el.classList.toggle('is-selected', opts[idx].code === opt.code);
      });
    });
    els.modalShipResults.appendChild(label);
  });
}

function bindPhotoRetry(img, onPermanentFail) {
  img.onerror = () => {
    if (img.dataset.retried === '1') {
      img.hidden = true;
      if (typeof onPermanentFail === 'function') onPermanentFail(img);
      return;
    }
    img.dataset.retried = '1';
    const rawSrc = img.getAttribute('src') || '';
    const cleanSrc = rawSrc.replace(/([?&])r=\d+(&|$)/, '$1').replace(/[?&]$/, '');
    const sep = cleanSrc.includes('?') ? '&' : '?';
    img.src = `${cleanSrc}${sep}r=${Date.now()}`;
  };
}

function createPhotoFallbackNode(tagName = 'div') {
  const el = document.createElement(tagName);
  el.className = 'card-photo-empty';
  el.textContent = 'Foto em breve';
  return el;
}

function setModalPhotoSrc(src, alt) {
  delete els.modalProdImg.dataset.retried;
  els.modalProdImg.hidden = false;
  els.modalMediaEmpty.hidden = true;
  els.modalProdImg.alt = alt || '';
  els.modalProdImg.src = src;
}

function openProductModal(productId) {
  const prod = state.productsById.get(productId);
  if (!prod) return;
  const cat = state.categoryById.get(prod.categoryId);

  state.modal.productId = productId;
  state.modal.photoIndex = 0;
  state.modal.size = state.cardSelectedSizes.get(productId) || '';
  state.modal.quantity = 1;
  state.modal.shippingOptions = [];
  state.modal.selectedShipping = null;

  els.modalProdCategory.textContent = cat ? cat.name : 'Mega Center';
  els.modalProdName.textContent = prod.name;
  els.modalProdPrice.textContent = formatBRL(prod.priceCents);
  els.modalProdDesc.textContent = prod.description || 'Peça disponível na Mega Center em João Monlevade.';
  els.modalSizeHint.hidden = true;
  els.modalShipResults.hidden = true;
  els.modalShipResults.innerHTML = '';
  els.modalShippingBlock.hidden = !state.catalog.shippingEnabled;

  if (prod.photos && prod.photos.length) {
    const first = prod.photos[0];
    setModalPhotoSrc(`/api/photos/${first.id}`, first.alt);
  } else {
    setModalPhotoSrc('/assets/img/logo-megacenter.webp', prod.name);
  }

  els.modalPhotoThumbs.innerHTML = '';
  if (prod.photos && prod.photos.length > 1) {
    els.modalPhotoThumbs.hidden = false;
    prod.photos.forEach((ph, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `thumb-btn${idx === 0 ? ' is-active' : ''}`;
      const img = document.createElement('img');
      if (idx > 0) img.loading = 'lazy';
      img.decoding = 'async';
      bindPhotoRetry(img, () => {
        if (!btn.querySelector('.card-photo-empty')) {
          btn.appendChild(createPhotoFallbackNode('span'));
        }
      });
      img.src = `/api/photos/${ph.id}`;
      img.alt = ph.alt;
      btn.appendChild(img);
      btn.addEventListener('click', () => {
        state.modal.photoIndex = idx;
        setModalPhotoSrc(`/api/photos/${ph.id}`, ph.alt);
        els.modalPhotoThumbs.querySelectorAll('.thumb-btn').forEach((b, i) => {
          b.classList.toggle('is-active', i === idx);
        });
      });
      els.modalPhotoThumbs.appendChild(btn);
    });
  } else {
    els.modalPhotoThumbs.hidden = true;
  }

  renderModalSizeButtons(prod);
  updateModalQuantityView(prod);

  els.productModal.hidden = false;
  els.productModalBody.scrollTop = 0;
  lockBackgroundScroll(true);
}

function closeProductModal() {
  els.productModal.hidden = true;
  lockBackgroundScroll(!els.cartModal.hidden || !els.photoViewer.hidden);
}

/* Visualizador Tela Cheia */
function applyViewerTransform() {
  const imgs = els.viewerTrack.querySelectorAll('.viewer-img');
  imgs.forEach((img, idx) => {
    if (idx === state.viewer.activeIndex) {
      img.style.transform = `translate3d(${state.viewer.panX}px, ${state.viewer.panY}px, 0) scale(${state.viewer.zoom})`;
    } else {
      img.style.transform = 'translate3d(0px, 0px, 0) scale(1)';
    }
  });
  els.viewerTrack.classList.toggle('is-zoomed', state.viewer.zoom > 1);
  els.viewerZoomOutBtn.disabled = state.viewer.zoom <= 1;
  els.viewerZoomInBtn.disabled = state.viewer.zoom >= 3;
}

function setViewerZoom(nextZoom) {
  state.viewer.zoom = Math.max(1, Math.min(3, nextZoom));
  if (state.viewer.zoom === 1) {
    state.viewer.panX = 0;
    state.viewer.panY = 0;
  }
  applyViewerTransform();
}

function openPhotoViewer(startIndex = 0) {
  const prod = state.productsById.get(state.modal.productId);
  if (!prod) return;
  const photos = prod.photos?.length
    ? prod.photos.map((ph) => ({ src: `/api/photos/${ph.id}`, alt: ph.alt }))
    : [{ src: '/assets/img/logo-megacenter.webp', alt: prod.name }];

  state.viewer.lastOpener = document.activeElement;
  state.viewer.activeIndex = Math.max(0, Math.min(photos.length - 1, startIndex));
  state.viewer.zoom = 1;
  state.viewer.panX = 0;
  state.viewer.panY = 0;

  els.viewerTrack.innerHTML = '';
  photos.forEach((ph, idx) => {
    const slide = document.createElement('div');
    slide.className = 'viewer-slide';
    const img = document.createElement('img');
    img.className = 'viewer-img';
    img.draggable = false;
    if (idx !== state.viewer.activeIndex) img.loading = 'lazy';
    bindPhotoRetry(img, () => {
      if (!slide.querySelector('.card-photo-empty')) {
        slide.appendChild(createPhotoFallbackNode('div'));
      }
    });
    img.src = ph.src;
    img.alt = ph.alt;
    slide.appendChild(img);
    slide.addEventListener('click', (e) => {
      if (e.target === slide) closePhotoViewer();
    });
    els.viewerTrack.appendChild(slide);
  });

  els.photoViewer.hidden = false;
  lockBackgroundScroll(true);
  applyViewerTransform();
  els.viewerTrack.scrollLeft = state.viewer.activeIndex * (els.viewerTrack.clientWidth || window.innerWidth);
  els.viewerCloseBtn.focus();
}

function closePhotoViewer() {
  if (els.photoViewer.hidden) return;
  els.photoViewer.hidden = true;
  state.viewer.zoom = 1;
  state.viewer.panX = 0;
  state.viewer.panY = 0;
  lockBackgroundScroll(!els.productModal.hidden || !els.cartModal.hidden);
  if (state.viewer.lastOpener && typeof state.viewer.lastOpener.focus === 'function') {
    state.viewer.lastOpener.focus();
  }
}

/* Modal Pedido (Carrinho) */
function renderCartModal() {
  reconcileCartWithCatalog();
  els.cartItemsList.innerHTML = '';

  if (!state.cart.length) {
    const empty = document.createElement('p');
    empty.textContent = 'Seu pedido está vazio. Escolha peças no catálogo para juntar aqui.';
    els.cartItemsList.appendChild(empty);
    els.cartShippingBlock.hidden = true;
    els.cartObsBlock.hidden = true;
    els.cartTotalsBlock.hidden = true;
    els.cartFinishBtn.disabled = true;
    return;
  }

  els.cartFinishBtn.disabled = false;
  els.cartShippingBlock.hidden = !state.catalog.shippingEnabled;
  els.cartObsBlock.hidden = false;
  els.cartTotalsBlock.hidden = false;

  let subtotalCents = 0;

  state.cart.forEach((item, idx) => {
    const prod = state.productsById.get(item.productId);
    if (!prod) return;
    subtotalCents += prod.priceCents * item.quantity;

    const row = document.createElement('div');
    row.className = 'cart-row';

    const img = document.createElement('img');
    img.className = 'cart-thumb';
    img.loading = 'lazy';
    img.decoding = 'async';
    bindPhotoRetry(img, () => {
      if (!row.querySelector('.card-photo-empty')) {
        row.insertBefore(createPhotoFallbackNode('div'), img.nextSibling);
      }
    });
    img.src = prod.photos?.length ? `/api/photos/${prod.photos[0].id}` : '/assets/img/logo-megacenter-192.webp';
    img.alt = prod.photos?.length ? prod.photos[0].alt : prod.name;

    const info = document.createElement('div');
    info.className = 'cart-info';
    const title = document.createElement('strong');
    title.textContent = prod.name;
    const sub = document.createElement('span');
    sub.textContent = `Tamanho ${item.size} • ${item.quantity}x ${formatBRL(prod.priceCents)}`;
    info.append(title, sub);

    const actions = document.createElement('div');
    actions.className = 'qty-row';
    const minus = document.createElement('button');
    minus.type = 'button';
    minus.className = 'qty-btn';
    minus.textContent = '-';
    minus.onclick = () => {
      if (item.quantity > 1) item.quantity -= 1;
      else state.cart.splice(idx, 1);
      state.cartShipping = null;
      saveCartToStorage();
      renderCartModal();
    };
    const plus = document.createElement('button');
    plus.type = 'button';
    plus.className = 'qty-btn';
    plus.textContent = '+';
    plus.onclick = () => {
      const maxQ = prod.maxQty || state.catalog.maxItemQty || 10;
      if (item.quantity < maxQ) {
        item.quantity += 1;
        state.cartShipping = null;
        saveCartToStorage();
        renderCartModal();
      }
    };
    actions.append(minus, plus);

    row.append(img, info, actions);
    els.cartItemsList.appendChild(row);
  });

  els.cartSubtotalVal.textContent = formatBRL(subtotalCents);
  const shipCents = state.cartShipping ? state.cartShipping.priceCents : 0;
  els.cartShipLine.hidden = !state.cartShipping;
  if (state.cartShipping) {
    els.cartShipVal.textContent = `${state.cartShipping.name} — ${formatBRL(shipCents)}`;
  }
  els.cartGrandVal.textContent = formatBRL(subtotalCents + shipCents);
}

function openCartModal() {
  renderCartModal();
  els.cartModal.hidden = false;
  lockBackgroundScroll(true);
}

function closeCartModal() {
  els.cartModal.hidden = true;
  lockBackgroundScroll(!els.productModal.hidden);
}

async function requestShipping(cepValue, items, resultsContainer, onSelect) {
  const cleanCep = cepValue.replace(/\D/g, '');
  if (cleanCep.length !== 8) {
    resultsContainer.innerHTML = '<p class="inline-hint">Informe um CEP válido com 8 números.</p>';
    resultsContainer.hidden = false;
    return;
  }

  resultsContainer.innerHTML = '<p class="control-label">Consultando Correios...</p>';
  resultsContainer.hidden = false;

  try {
    const res = await fetch('/api/shipping', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cep: cleanCep, items })
    });
    const data = await res.json();
    if (!res.ok || !data.available || !data.services?.length) {
      resultsContainer.innerHTML = '';
      const msg = document.createElement('p');
      msg.className = 'inline-hint';
      msg.textContent = data.message || 'Frete indisponível no momento.';
      const wa = document.createElement('a');
      wa.href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Olá! Quero consultar o frete para o CEP ${maskCep(cleanCep)}.`)}`;
      wa.target = '_blank';
      wa.rel = 'noopener noreferrer';
      wa.className = 'btn-solid btn-black btn-sm';
      wa.textContent = 'Consultar frete no WhatsApp';
      resultsContainer.append(msg, wa);
      return;
    }

    onSelect(data.services);
  } catch {
    resultsContainer.innerHTML = '';
    const msg = document.createElement('p');
    msg.className = 'inline-hint';
    msg.textContent = 'Frete indisponível no momento. Consulte pelo WhatsApp.';
    resultsContainer.appendChild(msg);
  }
}

function applyCategoryFilter(categoryId, options = {}) {
  const validId = categoryId && state.categoryById.has(categoryId) ? categoryId : '';
  state.selectedCategoryId = validId;
  saveCategoryToStorage(validId);

  const blocks = els.catalogCategories.querySelectorAll('.category-block');
  blocks.forEach((block) => {
    block.hidden = Boolean(validId) && block.dataset.categoryId !== validId;
  });

  const buttons = els.categoryFilterGroup.querySelectorAll('.category-filter-btn');
  let activeBtn = null;
  buttons.forEach((btn) => {
    const active = (btn.dataset.categoryId || '') === validId;
    btn.setAttribute('aria-pressed', String(active));
    btn.classList.toggle('is-active', active);
    if (active) activeBtn = btn;
  });

  if (options.scrollIntoView && activeBtn) {
    activeBtn.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }
}

function renderCategoryFilter(categories) {
  els.categoryFilterGroup.innerHTML = '';
  if (!categories.length) {
    els.categoryFilterBar.hidden = true;
    return;
  }

  els.categoryFilterBar.hidden = false;

  const makeBtn = (label, categoryId) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'category-filter-btn';
    btn.dataset.categoryId = categoryId;
    btn.textContent = label;
    btn.addEventListener('click', () => {
      applyCategoryFilter(categoryId, { scrollIntoView: true });
      ScrollTrigger.refresh();
    });
    return btn;
  };

  els.categoryFilterGroup.appendChild(makeBtn('Todos', ''));
  categories.forEach((cat) => {
    els.categoryFilterGroup.appendChild(makeBtn(cat.name, cat.id));
  });
}

/* Renderização do Catálogo por Categoria */
function renderCatalog() {
  els.catalogCategories.innerHTML = '';
  state.productsById.clear();
  state.categoryById.clear();

  const categories = state.catalog.categories || [];
  if (!categories.length) {
    renderCategoryFilter([]);
    const empty = document.createElement('div');
    empty.className = 'container';
    const box = document.createElement('div');
    box.className = 'catalog-empty';
    box.textContent = 'As peças da Mega Center serão publicadas aqui em breve.';
    empty.appendChild(box);
    els.catalogCategories.appendChild(empty);
    reconcileCartWithCatalog();
    return;
  }

  categories.forEach((cat) => {
    state.categoryById.set(cat.id, cat);

    const section = document.createElement('section');
    section.className = 'category-block';
    section.id = `cat-${cat.slug}`;
    section.dataset.categoryId = cat.id;

    const head = document.createElement('div');
    head.className = 'category-head';
    const h3 = document.createElement('h3');
    h3.className = 'category-title';
    h3.textContent = cat.name;
    head.appendChild(h3);

    const railWrap = document.createElement('div');
    railWrap.className = 'rail-wrap';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'rail-arrow is-prev';
    prevBtn.setAttribute('aria-label', `Voltar peças de ${cat.name}`);
    prevBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 18l-6-6 6-6"/></svg>';

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'rail-arrow is-next';
    nextBtn.setAttribute('aria-label', `Avançar peças de ${cat.name}`);
    nextBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 18l6-6-6-6"/></svg>';

    const rail = document.createElement('div');
    rail.className = 'product-rail';

    prevBtn.onclick = () => rail.scrollBy({ left: -rail.clientWidth * 0.75, behavior: 'smooth' });
    nextBtn.onclick = () => rail.scrollBy({ left: rail.clientWidth * 0.75, behavior: 'smooth' });

    const products = Array.isArray(cat.products) ? cat.products : [];
    if (!products.length) {
      const emptyWrap = document.createElement('div');
      emptyWrap.className = 'container';
      const emptyBox = document.createElement('div');
      emptyBox.className = 'catalog-empty';
      emptyBox.textContent = 'As peças da Mega Center serão publicadas aqui em breve.';
      emptyWrap.appendChild(emptyBox);
      section.append(head, emptyWrap);
      els.catalogCategories.appendChild(section);
      return;
    }

    products.forEach((prod) => {
      state.productsById.set(prod.id, prod);

      const card = document.createElement('article');
      card.className = 'product-card';

      const mediaBtn = document.createElement('button');
      mediaBtn.type = 'button';
      mediaBtn.className = 'card-media-btn';
      mediaBtn.setAttribute('aria-label', `Ver detalhes de ${prod.name}`);
      mediaBtn.onclick = () => openProductModal(prod.id);

      if (prod.photos && prod.photos.length) {
        const ph = prod.photos[0];
        const img = document.createElement('img');
        img.width = ph.width;
        img.height = ph.height;
        img.decoding = 'async';
        img.className = 'card-photo';
        bindPhotoRetry(img, () => {
          if (!mediaBtn.querySelector('.card-photo-empty')) {
            mediaBtn.appendChild(createPhotoFallbackNode('div'));
          }
        });
        img.src = `/api/photos/${ph.id}`;
        img.alt = ph.alt;
        mediaBtn.appendChild(img);
      } else {
        mediaBtn.appendChild(createPhotoFallbackNode('div'));
      }

      const body = document.createElement('div');
      body.className = 'card-body';

      const titleBtn = document.createElement('button');
      titleBtn.type = 'button';
      titleBtn.className = 'card-title-btn';
      titleBtn.textContent = prod.name;
      titleBtn.onclick = () => openProductModal(prod.id);

      const priceP = document.createElement('p');
      priceP.className = 'card-price';
      priceP.textContent = formatBRL(prod.priceCents);

      const sizeRow = document.createElement('div');
      sizeRow.className = 'size-row';

      const hint = document.createElement('p');
      hint.className = 'inline-hint';
      hint.textContent = 'Escolha o tamanho.';
      hint.hidden = true;

      (prod.sizes || []).forEach((sz) => {
        const sb = document.createElement('button');
        sb.type = 'button';
        sb.className = 'size-btn';
        sb.textContent = sz.label;
        sb.disabled = !sz.inStock;
        sb.onclick = () => {
          state.cardSelectedSizes.set(prod.id, sz.label);
          hint.hidden = true;
          sizeRow.querySelectorAll('.size-btn').forEach((b) => {
            b.classList.toggle('is-selected', b.textContent === sz.label);
          });
        };
        sizeRow.appendChild(sb);
      });

      const actions = document.createElement('div');
      actions.className = 'card-actions';

      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = 'btn-card-cta';
      buyBtn.innerHTML = '<span class="btn-sweep" aria-hidden="true"></span><span class="btn-label">Comprar agora</span>';
      buyBtn.onclick = () => {
        const chosen = state.cardSelectedSizes.get(prod.id);
        if (!chosen) {
          hint.hidden = false;
          return;
        }
        openWhatsAppUrl(buildSingleBuyMessage(prod, chosen, 1, null));
      };

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'btn-card-secondary';
      addBtn.textContent = 'Adicionar ao pedido';
      addBtn.onclick = () => {
        const chosen = state.cardSelectedSizes.get(prod.id);
        if (!chosen) {
          hint.hidden = false;
          return;
        }
        addToCart(prod.id, chosen, 1);
      };

      actions.append(buyBtn, addBtn);
      body.append(titleBtn, priceP, sizeRow, hint, actions);
      card.append(mediaBtn, body);
      rail.appendChild(card);
    });

    railWrap.append(prevBtn, rail, nextBtn);
    section.append(head, railWrap);
    els.catalogCategories.appendChild(section);
  });

  renderCategoryFilter(categories);
  reconcileCartWithCatalog();

  // Suporte a rota direta /peca/:slug ou /categoria/:slug
  const path = window.location.pathname;
  if (path.startsWith('/peca/')) {
    applyCategoryFilter(state.selectedCategoryId);
    const slug = decodeURIComponent(path.replace(/^\/peca\//, '').replace(/\/+$/, ''));
    for (const p of state.productsById.values()) {
      if (p.slug === slug) {
        openProductModal(p.id);
        break;
      }
    }
  } else if (path.startsWith('/categoria/')) {
    const slug = decodeURIComponent(path.replace(/^\/categoria\//, '').replace(/\/+$/, ''));
    const matchedCat = categories.find((c) => c.slug === slug);
    applyCategoryFilter(matchedCat ? matchedCat.id : state.selectedCategoryId);
    const target = document.getElementById(`cat-${slug}`);
    if (target) target.scrollIntoView({ behavior: 'smooth' });
  } else {
    applyCategoryFilter(state.selectedCategoryId);
  }
}

function setDrawerState(open) {
  if (!els.mobileDrawer || !els.navToggle) return;
  els.mobileDrawer.classList.toggle('is-open', open);
  els.navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) {
    els.mobileDrawer.removeAttribute('inert');
    if (els.siteHeader) els.siteHeader.classList.remove('is-hidden');
    lockBackgroundScroll(true);
    if (els.drawerClose) els.drawerClose.focus();
  } else {
    els.mobileDrawer.setAttribute('inert', '');
    lockBackgroundScroll(!els.productModal.hidden || !els.cartModal.hidden || !els.photoViewer.hidden);
  }
}

function initNavigationChrome() {
  if (els.siteHeader && 'IntersectionObserver' in window) {
    const darkSentinels = document.querySelectorAll('.dark-zone-sentinel');
    let activeDarkCount = 0;
    const sentinelState = new WeakMap();

    const headerToneObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const wasIntersecting = Boolean(sentinelState.get(entry.target));
        if (entry.isIntersecting !== wasIntersecting) {
          sentinelState.set(entry.target, entry.isIntersecting);
          activeDarkCount += entry.isIntersecting ? 1 : -1;
        }
      });
      els.siteHeader.classList.toggle('is-dark', activeDarkCount > 0);
    }, { rootMargin: '-44px 0px -88% 0px', threshold: 0 });

    darkSentinels.forEach((sentinel) => {
      sentinelState.set(sentinel, false);
      headerToneObserver.observe(sentinel);
    });
  }

  let lastScrollY = 0;
  let scrollTicking = false;
  const updateHeaderVisibility = () => {
    scrollTicking = false;
    if (!els.siteHeader) return;
    if (els.mobileDrawer && els.mobileDrawer.classList.contains('is-open')) {
      els.siteHeader.classList.remove('is-hidden');
      return;
    }
    const currentY = window.scrollY || 0;
    if (currentY < 72) els.siteHeader.classList.remove('is-hidden');
    else if (currentY > lastScrollY + 10) els.siteHeader.classList.add('is-hidden');
    else if (currentY < lastScrollY - 10) els.siteHeader.classList.remove('is-hidden');
    lastScrollY = currentY > 0 ? currentY : 0;
  };

  window.addEventListener('scroll', () => {
    if (!scrollTicking) {
      scrollTicking = true;
      window.requestAnimationFrame(updateHeaderVisibility);
    }
  }, { passive: true });

  if (els.navToggle && els.mobileDrawer) {
    els.navToggle.addEventListener('click', () => {
      setDrawerState(!els.mobileDrawer.classList.contains('is-open'));
    });
  }
  if (els.drawerClose) {
    els.drawerClose.addEventListener('click', () => {
      setDrawerState(false);
      if (els.navToggle) els.navToggle.focus();
    });
  }
  if (els.mobileDrawer) {
    els.mobileDrawer.querySelectorAll('a[href^="#"]').forEach((link) => {
      link.addEventListener('click', () => setDrawerState(false));
    });
  }

  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (event) => {
      const targetId = anchor.getAttribute('href');
      if (!targetId || targetId === '#') return;
      let targetEl = document.querySelector(targetId);
      if (targetId === '#categoryFilterBar' && (!targetEl || targetEl.hidden)) {
        targetEl = document.getElementById('catalogo');
      }
      if (!targetEl) return;
      event.preventDefault();
      if (state.lenis) state.lenis.scrollTo(targetEl, { offset: -72 });
      else targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

/* GSAP + ScrollTrigger + Lenis no padrão da referência */
function initMotion() {
  initNavigationChrome();

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sweepNodes = document.querySelectorAll('.btn-sweep');

  const syncSweepState = () => {
    const paused = document.hidden || prefersReducedMotion;
    sweepNodes.forEach((node) => {
      node.style.animationPlayState = paused ? 'paused' : 'running';
    });
  };
  document.addEventListener('visibilitychange', syncSweepState);

  if (!prefersReducedMotion && 'IntersectionObserver' in window && sweepNodes.length) {
    const sweepObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const sweep = entry.target.querySelector('.btn-sweep');
        if (sweep && !document.hidden) {
          sweep.style.animationPlayState = entry.isIntersecting ? 'running' : 'paused';
        }
      });
    }, { threshold: 0.05 });
    document.querySelectorAll('.btn-primary, .btn-card-cta, .btn-nav-cta, .wa-float-btn').forEach((btn) => {
      sweepObserver.observe(btn);
    });
  }

  if (prefersReducedMotion) return;

  ScrollTrigger.config({
    limitCallbacks: true,
    autoRefreshEvents: 'visibilitychange,DOMContentLoaded,load'
  });

  const mm = gsap.matchMedia();

  mm.add('(min-width: 1024px) and (pointer: fine)', () => {
    const lenis = new Lenis({ lerp: 0.09, smoothWheel: true, respectReducedMotion: true });
    state.lenis = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      state.lenis = null;
    };
  });

  mm.add('(min-width: 768px) and (pointer: fine)', () => {
    gsap.utils.toArray('[data-parallax]').forEach((el) => {
      const shift = Number(el.getAttribute('data-parallax')) || 30;
      const parentSection = el.closest('section, footer') || el;
      gsap.fromTo(el, { y: -shift * 0.45 }, {
        y: shift * 0.55,
        ease: 'none',
        scrollTrigger: {
          trigger: parentSection,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 0.6,
          invalidateOnRefresh: true
        }
      });
    });
  });

  gsap.utils.toArray('[data-reveal]').forEach((el, idx) => {
    gsap.from(el, {
      y: 16,
      opacity: 1,
      duration: 0.4,
      delay: Math.min((idx % 4) * 0.06, 0.18),
      ease: 'power2.out',
      immediateRender: false,
      scrollTrigger: { trigger: el, start: 'top 90%', once: true }
    });
  });

  const yearsCounter = document.getElementById('yearsCounter');
  if (yearsCounter) {
    const targetNum = Number(yearsCounter.getAttribute('data-count-to')) || 24;
    const counterState = { val: 0 };
    ScrollTrigger.create({
      trigger: yearsCounter,
      start: 'top 86%',
      once: true,
      onEnter: () => {
        gsap.to(counterState, {
          val: targetNum,
          duration: 1.0,
          ease: 'power2.out',
          onUpdate: () => {
            yearsCounter.textContent = String(Math.round(counterState.val));
          }
        });
      }
    });
  }

  const bgMarquees = [];
  gsap.utils.toArray('[data-bg-marquee]').forEach((track) => {
    const dir = track.getAttribute('data-bg-marquee');
    const duration = Number(track.getAttribute('data-duration')) || 42;
    const fromX = dir === 'right' ? -50 : 0;
    const toX = dir === 'right' ? 0 : -50;
    const tween = gsap.fromTo(
      track,
      { xPercent: fromX },
      { xPercent: toX, duration, ease: 'none', repeat: -1, force3D: true }
    );
    const host = track.closest('section') || track;
    bgMarquees.push({ tween, host, inView: true });
  });

  if (bgMarquees.length) {
    const syncBgMarquees = () => {
      bgMarquees.forEach((item) => {
        if (document.hidden || !item.inView) item.tween.pause();
        else item.tween.resume();
      });
    };
    document.addEventListener('visibilitychange', syncBgMarquees);

    if ('IntersectionObserver' in window) {
      const hosts = Array.from(new Set(bgMarquees.map((item) => item.host)));
      const bgObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          bgMarquees.forEach((item) => {
            if (item.host === entry.target) item.inView = entry.isIntersecting;
          });
        });
        syncBgMarquees();
      }, { threshold: 0.02 });
      hosts.forEach((host) => bgObserver.observe(host));
    }
  }

  let resizeTimer = null;
  const scheduleRefresh = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => ScrollTrigger.refresh(), 180);
  };
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => ScrollTrigger.refresh());
  }
  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
  window.addEventListener('orientationchange', scheduleRefresh, { passive: true });
}

/* Eventos */
bindPhotoRetry(els.modalProdImg, () => {
  els.modalMediaEmpty.hidden = false;
});
els.categoryFilterGroup.addEventListener('keydown', (e) => {
  const buttons = Array.from(els.categoryFilterGroup.querySelectorAll('.category-filter-btn'));
  if (!buttons.length) return;
  const currentIdx = buttons.indexOf(document.activeElement);
  if (currentIdx === -1) return;

  let nextIdx = -1;
  if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % buttons.length;
  else if (e.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + buttons.length) % buttons.length;
  else if (e.key === 'Home') nextIdx = 0;
  else if (e.key === 'End') nextIdx = buttons.length - 1;
  else return;

  e.preventDefault();
  buttons[nextIdx].focus();
  buttons[nextIdx].scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
});

els.categoryFilterGroup.addEventListener('wheel', (e) => {
  if (els.categoryFilterGroup.scrollWidth <= els.categoryFilterGroup.clientWidth) return;
  const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  if (!delta) return;
  e.preventDefault();
  els.categoryFilterGroup.scrollLeft += delta;
}, { passive: false });

{
  let dragState = { down: false, dragged: false, startX: 0, startScrollLeft: 0 };
  els.categoryFilterGroup.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    dragState = {
      down: true,
      dragged: false,
      startX: e.clientX,
      startScrollLeft: els.categoryFilterGroup.scrollLeft
    };
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragState.down) return;
    const dx = e.clientX - dragState.startX;
    if (Math.abs(dx) > 4) {
      dragState.dragged = true;
      els.categoryFilterGroup.classList.add('is-dragging');
      els.categoryFilterGroup.scrollLeft = dragState.startScrollLeft - dx;
    }
  });
  window.addEventListener('pointerup', () => {
    if (!dragState.down) return;
    dragState.down = false;
    els.categoryFilterGroup.classList.remove('is-dragging');
  });
  els.categoryFilterGroup.addEventListener('click', (e) => {
    if (dragState.dragged) {
      e.preventDefault();
      e.stopPropagation();
      dragState.dragged = false;
    }
  }, true);
}

els.openCartBtn.addEventListener('click', openCartModal);
els.closeCartModalBtn.addEventListener('click', closeCartModal);
els.cartModal.addEventListener('click', (e) => { if (e.target === els.cartModal) closeCartModal(); });

els.closeProductModalBtn.addEventListener('click', closeProductModal);
els.productModal.addEventListener('click', (e) => { if (e.target === els.productModal) closeProductModal(); });

els.modalMediaTrigger.addEventListener('click', () => openPhotoViewer(state.modal.photoIndex));
els.modalMediaTrigger.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    openPhotoViewer(state.modal.photoIndex);
  }
});

els.viewerCloseBtn.addEventListener('click', closePhotoViewer);
els.viewerZoomInBtn.addEventListener('click', () => setViewerZoom(state.viewer.zoom + 0.5));
els.viewerZoomOutBtn.addEventListener('click', () => setViewerZoom(state.viewer.zoom - 0.5));

els.viewerTrack.addEventListener('scroll', () => {
  if (state.viewer.zoom > 1) return;
  const width = els.viewerTrack.clientWidth || window.innerWidth;
  const nextIdx = Math.round(els.viewerTrack.scrollLeft / width);
  if (nextIdx !== state.viewer.activeIndex) {
    state.viewer.activeIndex = nextIdx;
  }
}, { passive: true });

els.viewerTrack.addEventListener('pointerdown', (e) => {
  if (state.viewer.zoom <= 1 || !e.target.classList.contains('viewer-img')) return;
  state.viewer.dragging = true;
  state.viewer.dragStartX = e.clientX;
  state.viewer.dragStartY = e.clientY;
  state.viewer.basePanX = state.viewer.panX;
  state.viewer.basePanY = state.viewer.panY;
  e.target.setPointerCapture(e.pointerId);
});

els.viewerTrack.addEventListener('pointermove', (e) => {
  if (!state.viewer.dragging) return;
  state.viewer.panX = state.viewer.basePanX + (e.clientX - state.viewer.dragStartX);
  state.viewer.panY = state.viewer.basePanY + (e.clientY - state.viewer.dragStartY);
  applyViewerTransform();
});

els.viewerTrack.addEventListener('pointerup', () => {
  state.viewer.dragging = false;
});
els.viewerTrack.addEventListener('pointercancel', () => {
  state.viewer.dragging = false;
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!els.photoViewer.hidden) closePhotoViewer();
    else if (!els.productModal.hidden) closeProductModal();
    else if (!els.cartModal.hidden) closeCartModal();
    else if (els.mobileDrawer && els.mobileDrawer.classList.contains('is-open')) {
      setDrawerState(false);
      if (els.navToggle) els.navToggle.focus();
    }
  }
});

els.modalQtyMinus.addEventListener('click', () => {
  const prod = state.productsById.get(state.modal.productId);
  if (!prod) return;
  state.modal.quantity -= 1;
  updateModalQuantityView(prod);
});

els.modalQtyPlus.addEventListener('click', () => {
  const prod = state.productsById.get(state.modal.productId);
  if (!prod) return;
  state.modal.quantity += 1;
  updateModalQuantityView(prod);
});

els.modalCepInput.addEventListener('input', () => {
  els.modalCepInput.value = maskCep(els.modalCepInput.value);
});

els.cartCepInput.addEventListener('input', () => {
  els.cartCepInput.value = maskCep(els.cartCepInput.value);
});

els.modalCalcShipBtn.addEventListener('click', () => {
  const prod = state.productsById.get(state.modal.productId);
  if (!prod) return;
  requestShipping(
    els.modalCepInput.value,
    [{ productId: prod.id, quantity: state.modal.quantity }],
    els.modalShipResults,
    (services) => {
      state.modal.shippingOptions = services;
      state.modal.selectedShipping = services[0] || null;
      renderModalShippingResults();
    }
  );
});

els.modalAddCartBtn.addEventListener('click', () => {
  if (!state.modal.size) {
    els.modalSizeHint.hidden = false;
    return;
  }
  addToCart(state.modal.productId, state.modal.size, state.modal.quantity);
  closeProductModal();
});

els.modalBuyNowBtn.addEventListener('click', () => {
  const prod = state.productsById.get(state.modal.productId);
  if (!prod) return;
  if (!state.modal.size) {
    els.modalSizeHint.hidden = false;
    return;
  }
  openWhatsAppUrl(buildSingleBuyMessage(prod, state.modal.size, state.modal.quantity, state.modal.selectedShipping));
});

els.cartCalcShipBtn.addEventListener('click', () => {
  const items = state.cart.map((it) => ({ productId: it.productId, quantity: it.quantity }));
  if (!items.length) return;
  requestShipping(els.cartCepInput.value, items, els.cartShipResults, (services) => {
    els.cartShipResults.innerHTML = '';
    els.cartShipResults.hidden = false;
    state.cartShipping = services[0] || null;
    services.forEach((opt) => {
      const label = document.createElement('label');
      label.className = `ship-option${state.cartShipping?.code === opt.code ? ' is-selected' : ''}`;
      const left = document.createElement('span');
      left.textContent = `${opt.name} — ${opt.days} dia(s) úteis`;
      const right = document.createElement('strong');
      right.textContent = formatBRL(opt.priceCents);
      label.append(left, right);
      label.addEventListener('click', () => {
        state.cartShipping = opt;
        els.cartShipResults.querySelectorAll('.ship-option').forEach((el, i) => {
          el.classList.toggle('is-selected', services[i].code === opt.code);
        });
        renderCartModal();
      });
      els.cartShipResults.appendChild(label);
    });
    renderCartModal();
  });
});

els.cartClearBtn.addEventListener('click', () => {
  state.cart = [];
  state.cartShipping = null;
  saveCartToStorage();
  renderCartModal();
});

els.cartFinishBtn.addEventListener('click', () => {
  if (!state.cart.length) return;
  let subtotal = 0;
  const lines = ['Olá, Mega Center! Quero finalizar este pedido:'];
  state.cart.forEach((it) => {
    const prod = state.productsById.get(it.productId);
    if (!prod) return;
    const cat = state.categoryById.get(prod.categoryId);
    subtotal += prod.priceCents * it.quantity;
    lines.push(
      `- ${prod.name} (${cat ? cat.name : ''}) | Tam: ${it.size} | Qtd: ${it.quantity} | Unit: ${formatBRL(prod.priceCents)}`
    );
  });
  lines.push(`Subtotal: ${formatBRL(subtotal)}`);
  if (state.cartShipping) {
    lines.push(
      `Frete (${state.cartShipping.name}): ${formatBRL(state.cartShipping.priceCents)} (${state.cartShipping.days} dia(s) úteis)`
    );
    lines.push(`Total informativo: ${formatBRL(subtotal + state.cartShipping.priceCents)}`);
  } else {
    lines.push(`Total informativo: ${formatBRL(subtotal)}`);
  }
  const note = els.cartNoteInput.value.trim();
  if (note) lines.push(`Observação: ${note}`);
  lines.push('Total informativo. Confirmação final pela loja.');
  openWhatsAppUrl(lines.join('\n'));
});

async function init() {
  state.cart = loadCartFromStorage();
  updateCartBadge();
  initMotion();

  try {
    const res = await fetch('/api/catalog');
    if (res.ok) {
      state.catalog = await res.json();
    }
  } catch {
    state.catalog = { shippingEnabled: true, maxItemQty: 10, categories: [] };
  }

  renderCatalog();
  ScrollTrigger.refresh();
}

init();
