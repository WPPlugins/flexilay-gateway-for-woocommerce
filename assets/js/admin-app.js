/* FlexiLay wp-admin (native, no iframe)
 * Uses WP core packages: wp.element, wp.components, wp.apiFetch
 */
(function () {
  var cfg = window.flexilayAdmin || {};
  var apiFetch = (window.wp && window.wp.apiFetch) ? window.wp.apiFetch : null;
  var el = (window.wp && window.wp.element) ? window.wp.element : null;
  var comps = (window.wp && window.wp.components) ? window.wp.components : null;

  if (!apiFetch || !el || !comps) return;

  // Nonce
  if (cfg.nonce && apiFetch.createNonceMiddleware) {
    apiFetch.use(apiFetch.createNonceMiddleware(cfg.nonce));
  }

  var h = el.createElement;

  function useState(initial) { return el.useState(initial); }
  function useEffect(fn, deps) { return el.useEffect(fn, deps); }
  function useRef(initial) { return el.useRef(initial); }

  function fetchJSON(path, opts) {
    return apiFetch(Object.assign({ path: '/flexilay/v1' + path }, opts || {}));
  }
// Error boundary to prevent blank screens and surface runtime errors
class ErrorBoundary extends el.Component {
  constructor(props){
    super(props);
    this.state = { hasError:false, error:null };
  }
  componentDidCatch(error){
    this.setState({ hasError:true, error: error ? (error.message || String(error)) : 'Unknown error' });
    try { console.error('[FlexiLay admin] render error', error); } catch(_) {}
  }
  render(){
    if (this.state.hasError){
      return h('div', null,
        h(NoticeBar, { status:'error', dismissible:false },
          'FlexiLay admin UI error: ' + this.state.error + '. Check browser console for details.'
        ),
        h(SupportFooter)
      );
    }
    return this.props.children;
  }
}

  function Card(props) {
    return h(comps.Card, { className: props.className || '' }, h(comps.CardBody, null, props.children));
  }

  function NoticeBar(props){
    return h(comps.Notice, { status: props.status || 'info', isDismissible: !!props.dismissible }, props.children);
  }

  function PageHeader(props){
    return h('div', { className: 'flexilay-header' },
      h('div', { className: 'flexilay-title' }, props.title),
      props.actions ? h('div', { className: 'flexilay-actions' }, props.actions) : null
    );
  }

  // Always-visible support contact. Rendered on every screen (and in the error
  // boundary) so merchants can reach us even if onboarding fails for any reason.
  function SupportFooter(){
    return h('div', { className: 'flexilay-support-footer', style: { marginTop: 24, paddingTop: 16, borderTop: '1px solid #dcdcde', textAlign: 'center' } },
      h('p', { className: 'flexilay-small', style: { margin: '0 0 6px', fontWeight: 600 } }, 'Need help? We\'re here for you.'),
      h('p', { className: 'flexilay-small', style: { margin: 0 } },
        'Email ',
        h('a', { href: 'mailto:support@flexilay.com' }, 'support@flexilay.com'),
        ', visit ',
        h('a', { href: 'https://flexilay.com', target: '_blank', rel: 'noopener noreferrer' }, 'flexilay.com'),
        ', or use the chat bubble at the bottom-right of this page.'
      )
    );
  }

  function Onboarding() {
    var _a = useState(false), loading = _a[0], setLoading = _a[1];
    var _b = useState(null), err = _b[0], setErr = _b[1];
    var _c = useState(null), status = _c[0], setStatus = _c[1];
    var _d = useState(null), pair = _d[0], setPair = _d[1];
    var _e = useState(null), settingsRes = _e[0], setSettingsRes = _e[1];
    var _f = useState({ docs: {} }), legal = _f[0], setLegal = _f[1];
    var _g = useState(false), savingLegal = _g[0], setSavingLegal = _g[1];
    var _hh = useState(null), hint = _hh[0], setHint = _hh[1];
    var _bs = useState(false), bootstrapped = _bs[0], setBootstrapped = _bs[1];
    var _dm = useState({ open:false, id:null, title:'', loading:false, html:'' }), docModal = _dm[0], setDocModal = _dm[1];

    // Server-fed legal routes (open in new tab; no iframes)
    var base = (cfg.apiBase || '').replace(/\/+$/,'');
    var LEGALS = [
      { id:'merchant-terms', title:'Merchant Terms of Service', desc:'How FlexiLay can be used by your business.', url: base ? (base + '/legal/merchant-terms') : '' },
      { id:'merchant-msa', title:'Merchant Service Agreement', desc:'Service scope, responsibilities, and policies.', url: base ? (base + '/legal/merchant-msa') : '' },
      { id:'privacy-policy', title:'Privacy Policy', desc:'How customer data is handled.', url: base ? (base + '/legal/privacy-policy') : '' }
    ];

    function refreshStatus(){
      setErr(null);
      return fetchJSON('/status').then(function(res){
        setStatus(res);
        return res;
      }).catch(function(e){ setErr(String(e && e.message ? e.message : e)); });
    }

    function refreshSettings(){
      return fetchJSON('/settings').then(function(res){
        setSettingsRes(res);

        if (res && res.merchantMissing) {
          setLegal({ docs: {} });
          try {
            var staleKey = 'flexilayAcceptedDocs:' + (cfg.shopDomain || '');
            if (window.localStorage) window.localStorage.removeItem(staleKey);
          } catch(_) {}
        }

        // Canonical: acceptedDocs: ["merchant-terms","merchant-msa","privacy-policy"]
        try {
          var s = res && res.settings ? res.settings : (res && res.ok && res.data && res.data.settings ? res.data.settings : null);
          if (s && Array.isArray(s.acceptedDocs)) {
            var map = {};
            s.acceptedDocs.forEach(function(id){ map[id] = true; });
            setLegal({ docs: map });
          } else if (!res || res.merchantMissing) {
            setLegal({ docs: {} });
          }
        } catch(_) {}

        return res;
      }).catch(function(e){ /* settings optional */ });
    }

    var autoReg = useRef(false);

    useEffect(function(){
      refreshSettings();
      maybeAutoRegister();
    }, []);

    // While registered-but-not-yet-paired, poll for approval so the page completes
    // on its own shortly after FlexiLay approves — no clicking required. The poll
    // interval is comfortably longer than the server pair cooldown (5s).
    var haveKey = (cfg.hasApiKey === true) || !!(pair && pair.apiKey);
    useEffect(function(){
      if (!bootstrapped || haveKey) return;
      var id = setInterval(function(){ doPair(true); }, 10000);
      return function(){ clearInterval(id); };
    }, [bootstrapped, haveKey]);

    function isRateLimited(e){
      return !!(e && (e.code === 'rate_limited' || /wait before trying again/i.test(String(e && e.message ? e.message : e))));
    }

    // Registration is automatic and is the BOOTSTRAP step: the /register connector
    // route (unlike /api/merchant/status, which is gated behind requireApprovedMerchant)
    // mints the install token server-side, creates the pending merchant, and returns
    // its status. We can't rely on /status here — it 403s until the merchant is
    // approved — so we register whenever we don't already hold an API key (= paired).
    function maybeAutoRegister(){
      if (autoReg.current) return;
      if (!base) return;                    // no API base configured — can't register
      if (cfg.hasApiKey === true) {         // already approved + paired
        refreshStatus();
        setBootstrapped(true);
        return;
      }
      autoReg.current = true;
      // Register (bootstrap), then immediately check approval so pre-approved
      // stores complete without a manual click. Quiet: don't surface transient errors.
      doRegister(true).then(function(){ return doPair(true); }).then(function(){ setBootstrapped(true); });
    }

    function doRegister(silent){
      setLoading(true); if (!silent) { setErr(null); setHint(null); }
      return fetchJSON('/onboarding/register', { method: 'POST', data: {} })
        .then(function(res){ setLoading(false); if (!silent) setPair(res); try { var staleKey = 'flexilayAcceptedDocs:' + (cfg.shopDomain || ''); if (window.localStorage) window.localStorage.removeItem(staleKey); } catch(_) {} refreshSettings(); return res; })
        .catch(function(e){ setLoading(false); if (silent || isRateLimited(e)) return; setErr(String(e && e.message ? e.message : e)); });
    }

    function doPair(quiet){
      setLoading(true); if (!quiet) { setErr(null); setHint(null); }
      return fetchJSON('/onboarding/pair', { method: 'POST', data: {} })
        .then(function(res){ setLoading(false); setPair(res); try { var staleKey = 'flexilayAcceptedDocs:' + (cfg.shopDomain || ''); if (window.localStorage) window.localStorage.removeItem(staleKey); } catch(_) {} refreshStatus(); refreshSettings(); return res; })
        .catch(function(e){ setLoading(false); if (quiet) return; if (isRateLimited(e)) { setHint('Checking with FlexiLay… please wait a few seconds and try again.'); return; } setErr(String(e && e.message ? e.message : e)); });
    }

    // Re-check approval on demand (used by the Refresh / Check Approval buttons).
    // Pre-approval /status just 403s, so a plain status refresh looks like it does
    // nothing — pairing is what actually advances the state.
    function recheck(){ setHint(null); doPair(false); }

    function doStripeConnect(){
      setLoading(true); setErr(null);
      fetchJSON('/stripe/connect/start')
        .then(function(res){
          setLoading(false);
          if (res && res.ok && res.url) {
            window.open(res.url, '_blank', 'noopener,noreferrer');
            return;
          }
          try { setErr('Stripe connect failed: ' + JSON.stringify(res, null, 2)); }
          catch (_) { setErr('Stripe connect failed.'); }
        })
        .catch(function(e){ setLoading(false); setErr(String(e && e.message ? e.message : e)); });
    }

    function toggleDoc(id){
      setLegal(function(prev){
        var next = { docs: Object.assign({}, (prev && prev.docs) ? prev.docs : {}) };
        next.docs[id] = !next.docs[id];
        return next;
      });
    }

    // Legal docs open in a modal (not a new tab). The document HTML is fetched
    // server-side (see /legal proxy) and shown in an isolated srcdoc iframe, then
    // the merchant accepts inline — matching the Shopify/standalone flow.
    function openDoc(d){
      setDocModal({ open:true, id:d.id, title:d.title, loading:true, html:'' });
      fetchJSON('/legal?doc=' + encodeURIComponent(d.id))
        .then(function(res){
          var html = (res && res.ok && res.html) ? String(res.html) : '';
          setDocModal(function(prev){
            if (!prev.open || prev.id !== d.id) return prev; // modal changed/closed meanwhile
            return Object.assign({}, prev, { loading:false, html: html || '<p style="font-family:sans-serif;padding:16px">Could not load this document. Please try again, or email support@flexilay.com.</p>' });
          });
        })
        .catch(function(){
          setDocModal(function(prev){
            if (!prev.open || prev.id !== d.id) return prev;
            return Object.assign({}, prev, { loading:false, html: '<p style="font-family:sans-serif;padding:16px">Could not load this document. Please try again, or email support@flexilay.com.</p>' });
          });
        });
    }

    function closeDoc(){
      setDocModal({ open:false, id:null, title:'', loading:false, html:'' });
    }

    function acceptDoc(id){
      setLegal(function(prev){
        var next = { docs: Object.assign({}, (prev && prev.docs) ? prev.docs : {}) };
        next.docs[id] = true;
        return next;
      });
      closeDoc();
    }

    function acceptedCount(){
      var d = (legal && legal.docs) ? legal.docs : {};
      var n = 0;
      LEGALS.forEach(function(x){ if (d[x.id]) n++; });
      return n;
    }

    function savedAcceptedCount(){
      try {
        var s = settingsRes && settingsRes.settings ? settingsRes.settings : (settingsRes && settingsRes.ok && settingsRes.data && settingsRes.data.settings ? settingsRes.data.settings : null);
        return (s && Array.isArray(s.acceptedDocs)) ? s.acceptedDocs.length : 0;
      } catch(_) {
        return 0;
      }
    }

    function allAccepted(){
      return acceptedCount() === LEGALS.length;
    }

    function savedAllAccepted(){
      return savedAcceptedCount() === LEGALS.length;
    }

function saveAcceptance(){
  if (!base) {
    setErr('FlexiLay API Base URL is not configured.');
    return;
  }

  setSavingLegal(true);
  setErr(null);

  var d = (legal && legal.docs) ? legal.docs : {};
  var accepted = LEGALS.filter(function(x){ return !!d[x.id]; }).map(function(x){ return x.id; });

  if (accepted.length !== LEGALS.length) {
    setSavingLegal(false);
    setErr('All legal documents must be accepted before saving.');
    return;
  }

  var currentSettings =
    (settingsRes && settingsRes.settings)
      ? settingsRes.settings
      : (settingsRes && settingsRes.ok && settingsRes.data && settingsRes.data.settings
          ? settingsRes.data.settings
          : {});

  var mergedSettings = Object.assign({}, currentSettings, {
    acceptedDocs: accepted
  });

  function responseAcceptedCount(res){
    try {
      var s = res && res.settings ? res.settings : (res && res.ok && res.data && res.data.settings ? res.data.settings : null);
      return (s && Array.isArray(s.acceptedDocs)) ? s.acceptedDocs.length : 0;
    } catch(_) {
      return 0;
    }
  }

  fetchJSON('/settings', {
    method: 'POST',
    data: {
      settings: mergedSettings
    }
  })
    .then(function(settingsSaveRes){
      if (responseAcceptedCount(settingsSaveRes) !== LEGALS.length) {
        throw new Error('FlexiLay did not persist the legal acceptance server-side. The backend must save acceptedDocs before onboarding can complete.');
      }

      return fetchJSON('/onboarding/complete', {
        method: 'POST',
        data: {
          acceptedDocs: accepted
        }
      });
    })
    .then(function(onboardingRes){
      if (onboardingRes && onboardingRes.ok === false) {
        throw new Error(onboardingRes.error || onboardingRes.message || 'FlexiLay could not complete onboarding after legal acceptance was submitted.');
      }

      var map = {};
      accepted.forEach(function(id){ map[id] = true; });
      setLegal({ docs: map });

      return Promise.all([
        refreshSettings(),
        refreshStatus()
      ]);
    })
    .then(function(results){
      var refreshedSettings = results && results[0] ? results[0] : null;
      if (responseAcceptedCount(refreshedSettings) !== LEGALS.length) {
        throw new Error('Legal acceptance was submitted, but FlexiLay did not return the saved documents. The server still needs to persist acceptedDocs.');
      }
      setSavingLegal(false);
    })
    .catch(function(e){
      setSavingLegal(false);
      setErr(String(e && e.message ? e.message : e));
      try { console.error('Save Acceptance failed:', e); } catch(_) {}
    });
}

    function hasTruthyKey(obj, keys){
      if (!obj || typeof obj !== 'object') return false;
      for (var i = 0; i < keys.length; i++) {
        var v = obj[keys[i]];
        if (typeof v === 'boolean') return v;
        if (typeof v === 'number') return !!v;
        if (typeof v === 'string') {
          var s = v.trim().toLowerCase();
          if (s === 'true' || s === 'yes' || s === 'connected' || s === 'complete' || s === 'approved') return true;
          if (s === 'false' || s === 'no' || s === 'incomplete' || s === 'pending' || s === 'not_connected') return false;
        }
      }
      return false;
    }

    function merchantMissing(obj){
      if (!obj || typeof obj !== 'object') return false;
      var parts = [];
      ['error', 'message', 'msg', 'detail', 'details', 'raw'].forEach(function(k){
        if (obj[k] != null) parts.push(String(obj[k]));
      });
      var hay = parts.join(' | ').toLowerCase();
      return hay.indexOf('merchant not found') >= 0 || hay.indexOf('not found') >= 0;
    }

    // Approval/pairing state is driven by whether we hold an API KEY — the backend
    // only issues one once the merchant is approved AND paired. /api/merchant/status
    // is gated behind requireApprovedMerchant (403s until approved), so it is NOT a
    // reliable pre-approval signal; we read the register/pair response instead.
    var hasKey = (cfg.hasApiKey === true) || !!(pair && pair.apiKey) || !!(status && status.localApiKeyPresent === true);

    // Status text FlexiLay returned on the register/pair call, plus anything the
    // (possibly 403) /status body tells us — used only as a secondary signal.
    var pairStatusStr = (pair && pair.status != null) ? String(pair.status).toLowerCase() : '';
    var statusBlob = '';
    try { statusBlob = String((status && (status.raw || status.error || status.message)) || '').toLowerCase(); } catch(_) { statusBlob = ''; }

    var isSuspended = pairStatusStr === 'suspended' || statusBlob.indexOf('suspend') >= 0;
    var step1Complete = hasKey;
    var registeredThisSession = autoReg.current || !!(pair && pair.ok);
    var awaitingApproval = !hasKey && !isSuspended && (pairStatusStr === 'pending' || registeredThisSession || statusBlob.indexOf('pending') >= 0);
    var settingUp = !hasKey && !isSuspended && !awaitingApproval;     // bootstrapping (registering)
    var showRetryRegister = !hasKey && !isSuspended && !!err && !loading;

    // Steps 2 & 3 only unlock after approval, when /status + /settings succeed.
    var stripeConnected = hasTruthyKey(status, ['stripeConnected', 'stripe_connected', 'hasStripeAccount', 'stripeAccountConnected']);
    var legalsComplete = hasKey && savedAllAccepted();
    var legalsPendingSave = hasKey && allAccepted() && !savedAllAccepted();
    var onboardingComplete = step1Complete && stripeConnected && legalsComplete;

    // If everything is complete, show a simplified completion screen
    if (onboardingComplete && stripeConnected && legalsComplete) {
      var baseAdmin = (window.ajaxurl ? window.ajaxurl.replace('/admin-ajax.php','') : '');
      var paymentsUrl = baseAdmin + '/admin.php?page=wc-settings&tab=checkout&from=PAYMENTS_MENU_ITEM';
      var plansUrl = baseAdmin + '/admin.php?page=flexilay-plans';

      return h('div', null,
        h(PageHeader, {
          title: 'FlexiLay Onboarding',
          actions: h(comps.Button, { isPrimary: true, isBusy: loading, disabled: loading, onClick: function(){ refreshStatus(); refreshSettings(); } }, 'Refresh')
        }),

        err ? h(NoticeBar, { status: 'error' }, err) : null,

        h(Card, null,
          h('h3', { className:'flexilay-h3' }, 'Your onboarding is complete'),
          h('p', { className:'flexilay-p' }, 'You are now ready to accept payments through your checkout.'),
          h('div', { className:'flexilay-row', style:{marginTop:12} },
            h(comps.Button, { isPrimary:true, onClick:function(){ window.location.href = paymentsUrl; } }, 'Enable payment method'),
            h(comps.Button, { isSecondary:true, onClick:function(){ window.location.href = plansUrl; } }, 'Go to Your Plans')
          ),
          h('div', { style:{height:12} }),
          h('p', { className:'flexilay-small' }, 'If you would like to read more about how FlexiLay works, head to our website.'),
          h('p', null,
            h('a', { href:'https://flexilay.com', target:'_blank', rel:'noopener noreferrer' }, 'flexilay.com')
          ),
          h('p', { className:'flexilay-small' }, 'If you need assistance, please use the chat bubble at the bottom of the page for help.')
        )
      );
    }


    function StepPill(label, ok){
      var cls = ok ? 'flexilay-pill flexilay-pill-ok' : 'flexilay-pill flexilay-pill-bad';
      return h('span', { className: cls }, label);
    }

    function StepCard(n, title, desc, ok){
      return h('div', { className:'flexilay-step-card' + (ok ? ' is-ok' : '') },
        h('div', { className:'flexilay-step-num' }, String(n)),
        h('div', { className:'flexilay-step-main' },
          h('div', { className:'flexilay-step-title' }, title),
          h('div', { className:'flexilay-step-desc' }, desc)
        ),
        ok ? h('div', { className:'flexilay-step-check' }, '✓') : null
      );
    }

    return h('div', null,
      h(PageHeader, {
        title: 'FlexiLay Onboarding',
        actions: h(comps.Button, { isPrimary: true, isBusy: loading, disabled: loading, onClick: recheck }, 'Refresh')
      }),

      err ? h(NoticeBar, { status: 'error' }, err) : null,

      hint ? h(NoticeBar, { status: 'info', dismissible:true }, hint) : null,

      settingUp ? h(NoticeBar, { status:'info', dismissible:false },
        showRetryRegister
          ? h('span', null, 'We couldn\'t reach FlexiLay to register your store automatically. ',
              h('a', { href:'#', onClick:function(e){ e.preventDefault(); recheck(); } }, 'Retry'),
              ' or email ', h('a', { href:'mailto:support@flexilay.com' }, 'support@flexilay.com'), '.')
          : h('span', null, 'Registering your store with FlexiLay…')
      ) : null,

      awaitingApproval ? h(NoticeBar, { status:'warning', dismissible:false },
        h('strong', null, 'Awaiting FlexiLay approval. '),
        'Your store has been registered and is pending approval (usually within 24 hours). Once approved, click ',
        h('strong', null, 'Check Approval'), ' in Step 1 to finish. Taking longer than 24 hours? Email ',
        h('a', { href:'mailto:support@flexilay.com' }, 'support@flexilay.com'), '.'
      ) : null,

      isSuspended ? h(NoticeBar, { status:'error', dismissible:false },
        h('strong', null, 'Your FlexiLay account is suspended. '),
        'Please email ', h('a', { href:'mailto:support@flexilay.com' }, 'support@flexilay.com'), ' to resolve this.'
      ) : null,

      h(Card, null,
        h('h3', { className:'flexilay-h3' }, 'Welcome — let\'s get you set up'),
        h('p', { className:'flexilay-p' }, 'Complete the steps below to enable FlexiLay in your WooCommerce checkout. You\'ll connect Stripe, accept required documents, and then you\'re ready to create test plans.' )
      ),

      h(Card, { className:'flexilay-hero' },
        h('div', { className:'flexilay-hero-top' },
          h('div', { className:'flexilay-hero-title' }, 'Setup Progress'),
          h('div', { className:'flexilay-hero-pills' },
  StepPill(onboardingComplete ? 'Onboarding Complete' : 'Onboarding Incomplete', onboardingComplete),
  StepPill(stripeConnected ? 'Stripe Connected' : 'Stripe Not Connected', stripeConnected)
)
        ),
        h('div', { className:'flexilay-steps' },
          StepCard(1, 'Register & Pair', 'Create/refresh your merchant profile in FlexiLay.', step1Complete),
          StepCard(2, 'Connect Stripe', 'Connect your Stripe account to enable payments.', stripeConnected),
          StepCard(3, 'Accept Legal Documents', 'Accept required documents to complete setup.', legalsComplete)
        )
      ),

      h('div', { className:'flexilay-grid flexilay-grid-3' },

        h(Card, null,
          h('h3', { className:'flexilay-h3' }, 'Step 1 — Registration & Approval'),
          h('p', { className:'flexilay-p' }, 'Your store is registered with FlexiLay automatically. FlexiLay then reviews and approves your account (usually within 24 hours). This step finishes on its own once approved — or click Check Approval to refresh now.'),
          h('div', { className:'flexilay-row' },
            h(comps.Button, { isPrimary:true, isBusy:loading, disabled:loading, onClick: recheck }, 'Check Approval')
          ),
          awaitingApproval ? h('p', { className:'flexilay-small', style:{ marginTop:8 } }, '⏳ Awaiting FlexiLay approval…') : null,
          settingUp && !showRetryRegister ? h('p', { className:'flexilay-small', style:{ marginTop:8 } }, '⏳ Registering your store…') : null
        ),

        h(Card, null,
          h('h3', { className:'flexilay-h3' }, 'Step 2 — Connect Stripe'),
          h('p', { className:'flexilay-p' }, 'Stripe is required to process deposits and scheduled instalments.'),
          h('div', { className:'flexilay-row' },
            h(comps.Button, { isPrimary:true, isBusy:loading, disabled:loading || !step1Complete, onClick: doStripeConnect }, stripeConnected ? 'Stripe Connected' : 'Connect Stripe')
          ),
          stripeConnected ? h(NoticeBar, { status:'success' }, 'Stripe Connected.') : h(NoticeBar, { status:'warning' }, 'Not Connected Yet.')
        ),

        h(Card, null,
          h('h3', { className:'flexilay-h3' }, 'Step 3 — Accept Legal Documents'),
          h('p', { className:'flexilay-p' }, 'View each document, then click Accept.'),
          h('div', { className:'flexilay-legal-list' },
            LEGALS.map(function(d){
              return h('div', { className:'flexilay-legal-item', key:d.id },
                h('div', { className:'flexilay-legal-title' }, d.title),
                d.desc ? h('div', { className:'flexilay-small' }, d.desc) : null,
                h('div', { className:'flexilay-row', style:{marginTop:8} },
                  h(comps.Button, { isSecondary:true, onClick:function(){ openDoc(d); } }, 'View'),
                  h('span', { style:{display:'inline-block', width:8} }),
                  h('label', { className:'flexilay-check' },
                    h('input', { type:'checkbox', checked: !!(legal && legal.docs && legal.docs[d.id]), onChange:function(){ toggleDoc(d.id); } }),
                    h('span', null, 'Accepted')
                  )
                )
              );
            })
          ),
          h('div', { className:'flexilay-row', style:{marginTop:12} },
            h(comps.Button, { isPrimary:true, isBusy:savingLegal, disabled:savingLegal || !allAccepted(), onClick: saveAcceptance }, 'Save Acceptance')
          ),
          legalsComplete
            ? h(NoticeBar, { status:'success' }, 'All legal documents accepted and saved.')
            : (legalsPendingSave
              ? h(NoticeBar, { status:'warning' }, 'All documents are ticked, but you still need to click Save Acceptance to complete onboarding.')
              : h(NoticeBar, { status:'info' }, 'All documents must be accepted and saved to complete onboarding.'))
        )
      ),

      docModal.open ? h(comps.Modal, {
        title: docModal.title || 'Document',
        onRequestClose: closeDoc,
        shouldCloseOnClickOutside: true,
        className: 'flexilay-doc-modal',
        style: { maxWidth: 820, width: '92vw' }
      },
        docModal.loading
          ? h('p', { className:'flexilay-p' }, 'Loading…')
          : h('iframe', { srcDoc: docModal.html, title: docModal.title || 'Document', style: { width:'100%', height:'60vh', border:'1px solid #dcdcde', borderRadius:6, background:'#fff' } }),
        h('div', { className:'flexilay-row', style:{ marginTop:12, justifyContent:'flex-end' } },
          h(comps.Button, { isSecondary:true, onClick: closeDoc }, 'Close'),
          h('span', { style:{display:'inline-block', width:8} }),
          h(comps.Button, { isPrimary:true, disabled: docModal.loading, onClick:function(){ acceptDoc(docModal.id); } },
            (legal && legal.docs && legal.docs[docModal.id]) ? 'Accepted ✓' : 'Accept')
        )
      ) : null
    );
  }

  function Overview() {
    var _a = useState(null), data = _a[0], setData = _a[1];
    var _b = useState(null), err = _b[0], setErr = _b[1];
    var _c = useState(false), loading = _c[0], setLoading = _c[1];
    var _d = useState(null), settingsRes = _d[0], setSettingsRes = _d[1];

    function load(){
      setLoading(true);
      setErr(null);
      Promise.all([fetchJSON('/status'), fetchJSON('/settings').catch(function(){ return null; })])
        .then(function(arr){ setData(arr[0]); setSettingsRes(arr[1]); setLoading(false); })
        .catch(function(e){ setErr(String(e && e.message ? e.message : e)); setLoading(false); });
    }

    useEffect(function(){ load(); }, []);

    function hasTruthyKey(obj, keys){
      if (!obj || typeof obj !== 'object') return false;
      for (var i = 0; i < keys.length; i++) {
        var v = obj[keys[i]];
        if (typeof v === 'boolean') return v;
        if (typeof v === 'number') return !!v;
        if (typeof v === 'string') {
          var s = v.trim().toLowerCase();
          if (s === 'true' || s === 'yes' || s === 'connected' || s === 'complete' || s === 'approved') return true;
          if (s === 'false' || s === 'no' || s === 'incomplete' || s === 'pending' || s === 'not_connected') return false;
        }
      }
      return false;
    }

    function acceptedDocsCount(res){
      try {
        var s = res && res.settings ? res.settings : (res && res.ok && res.data && res.data.settings ? res.data.settings : null);
        return (s && Array.isArray(s.acceptedDocs)) ? s.acceptedDocs.length : 0;
      } catch(_) {
        return 0;
      }
    }

    var merchantMissing = !!(data && data.merchantMissing);
    var stripeConnected = merchantMissing ? false : hasTruthyKey(data, ['stripeConnected', 'stripe_connected', 'hasStripeAccount', 'stripeAccountConnected']);
    var step1Complete = merchantMissing ? false : hasTruthyKey(data, ['paired', 'isPaired', 'pairComplete', 'apiKeyPresent', 'hasApiKey', 'registered', 'localApiKeyPresent']);
    var legalsComplete = merchantMissing ? false : acceptedDocsCount(settingsRes) >= 3;
    var onboardingComplete = merchantMissing ? false : (hasTruthyKey(data, ['onboardingComplete', 'onboardingCompleted', 'isOnboardingComplete']) || (step1Complete && stripeConnected && legalsComplete));

    function goOnboarding(){
      window.location.href = (window.ajaxurl ? window.ajaxurl.replace('/admin-ajax.php','') : '') + '/admin.php?page=flexilay-onboarding';
    }

    function Pill(label, ok){
      var cls = ok ? 'flexilay-pill flexilay-pill-ok' : 'flexilay-pill flexilay-pill-bad';
      return h('span', { className: cls }, label);
    }

    return h('div', null,
      h(PageHeader, {
        title: 'Welcome to FlexiLay',
        actions: h('div', null,
          h(comps.Button, { isSecondary:true, isBusy:loading, disabled:loading, onClick: load }, 'Refresh'),
          h('span', { style:{display:'inline-block', width:8} }),
          h(comps.Button, { isPrimary:true, onClick: goOnboarding, disabled: onboardingComplete }, onboardingComplete ? 'All set' : 'Finish onboarding')
        )
      }),

      h(Card, { className:'flexilay-brand-tile' },
        h('div', { className:'flexilay-brand' },
          h('img', { className:'flexilay-brand-logo', src: (cfg.pluginUrl || '') + 'assets/img/LayBy_poweredby_FlexiLay.png', alt:'LayBy powered by FlexiLay' })
        )
      ),

      err ? h(NoticeBar, { status: 'error' }, err) : null,

      h(Card, null,
        h('h3', { className:'flexilay-h3' }, 'Welcome — let\'s get you set up'),
        h('p', { className:'flexilay-p' }, 'Complete the steps below to enable FlexiLay in your WooCommerce checkout. You\'ll connect Stripe, accept required documents, and then you\'re ready to create test plans.' )
      ),

      h(Card, { className:'flexilay-hero' },
        h('div', { className:'flexilay-hero-top' },
          h('div', { className:'flexilay-hero-title' }, 'Status monitor'),
          h('div', { className:'flexilay-hero-pills' },
            Pill(onboardingComplete ? 'Onboarding Complete' : 'Onboarding Incomplete', onboardingComplete),
            Pill(stripeConnected ? 'Stripe Connected' : 'Stripe Not Connected', stripeConnected),
          )
        ),
        (!onboardingComplete)
          ? h(NoticeBar, { status:'warning' }, h('span', null, 'You are not fully set up yet. ', h('a', { href:'#', onClick:function(e){e.preventDefault(); goOnboarding();}}, 'Go to Onboarding'), ' to complete setup.'))
          : h(NoticeBar, { status:'success' }, 'You’re ready to offer FlexiLay at checkout.')
      ),

      h('div', { className:'flexilay-grid flexilay-grid-2' },
        h(Card, null,
          h('h3', { className:'flexilay-h3' }, 'How FlexiLay works for WooCommerce'),
          h('p', { className:'flexilay-p' }, 'FlexiLay lets customers choose a deposit and payment schedule (weekly, fortnightly, or monthly). FlexiLay creates a payment plan in Stripe and manages scheduled payments.'),
          h('ul', { className:'flexilay-ul' },
            h('li', null, 'Customers complete their plan setup after checkout.'),
            h('li', null, 'Payments are processed through your connected Stripe account.'),
            h('li', null, 'You can track plans, balances, and status from your FlexiLay dashboard here in WordPress.')
          ),
          h('p', { className:'flexilay-small' }, 'Tip: FlexiLay is a lay-by model — customers receive goods once the plan is fully paid.')
        ),

        h(Card, null,
          h('h3', { className:'flexilay-h3' }, 'Watch videos'),
          h('div', { className:'flexilay-video' },
            h('div', { className:'flexilay-video-title' }, 'Onboarding walkthrough'),
            h(comps.Button, {
              isPrimary:true,
              onClick:function(){
                var u = cfg.onboardingVideoUrl || '';
                if (!u) { alert('Video link not set yet. Add it in FlexiLay settings (coming).'); return; }
                window.open(u, '_blank', 'noopener,noreferrer');
              }
            }, 'Watch onboarding video')
          ),
          h('div', { className:'flexilay-video' },
            h('div', { className:'flexilay-video-title' }, 'Add FlexiLay to checkout'),
            h(comps.Button, {
              isSecondary:true,
              onClick:function(){
                var u = cfg.checkoutVideoUrl || '';
                if (!u) { alert('Video link not set yet. Add it in FlexiLay settings (coming).'); return; }
                window.open(u, '_blank', 'noopener,noreferrer');
              }
            }, 'Adding FlexiLay to your checkout')
          ),
          h('div', { className:'flexilay-divider' }),
          h('p', { className:'flexilay-small' }, 'Need help? Head to the Onboarding tab any time to re-run setup and check your connection status.')
        )
      )
    );
  }

  function Plans() {
    var _a = useState(null), res = _a[0], setRes = _a[1];
    var _b = useState(null), statusRes = _b[0], setStatusRes = _b[1];
    var _c = useState(null), err = _c[0], setErr = _c[1];
    var _d = useState(false), loading = _d[0], setLoading = _d[1];
    var _e = useState(false), acting = _e[0], setActing = _e[1];

    var _f = useState(''), q = _f[0], setQ = _f[1];
    var _g = useState('all'), filterStatus = _g[0], setFilterStatus = _g[1];

    var _h = useState(null), selected = _h[0], setSelected = _h[1];
	var _i = useState(false), createOpen = _i[0], setCreateOpen = _i[1];
    var _j = useState({ totalCents:'', customerName:'', customerEmail:'', notes:'' }), createForm = _j[0], setCreateForm = _j[1];

    function load(){
      setLoading(true); setErr(null);
      Promise.all([
        fetchJSON('/plans?limit=200'),
        fetchJSON('/status')
      ]).then(function(arr){
        setRes(arr[0]);
        setStatusRes(arr[1]);
        setLoading(false);
      }).catch(function(e){
        setErr(String(e && e.message ? e.message : e));
        setLoading(false);
      });
    }

    useEffect(function(){ load(); }, []);

    function centsToMoney(cents, currency){
      if (cents == null) return '';
      var v = Number(cents)/100;
      try {
        return new Intl.NumberFormat(undefined, { style:'currency', currency: (currency || 'AUD') }).format(v);
      } catch(_) {
        return (currency || '') + ' ' + v.toFixed(2);
      }
    }

    function fmtDate(iso){
      if (!iso) return '';
      var d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleString();
    }

    function badge(label, tone){
      var cls = 'flexilay-badge';
      if (tone) cls += ' ' + tone;
      return h('span', { className: cls }, label);
    }

    function planStatusBadge(p){
      var s = String(p.status || '').toLowerCase();
      if (s === 'completed') return badge('Completed','is-ok');
      if (s === 'active') return badge('Active','is-ok');
      if (s === 'overdue') return badge('Overdue','is-bad');
      if (s === 'cancelled') return badge('Cancelled','is-muted');
      if (s === 'abandoned') return badge('Abandoned','is-muted');
      if (s === 'draft') return badge('Draft','is-muted');
      if (s === 'demo') return badge('Demo','is-demo');
      return badge(p.status || '—','is-muted');
    }

    function dueToday(p){
      if (!p || !p.charges) return false;
      var now = new Date();
      var start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      var end = new Date(now.getFullYear(), now.getMonth(), now.getDate()+1);
      return (p.charges || []).some(function(c){
        var st = String(c.status||'').toLowerCase();
        if (st !== 'scheduled' && st !== 'overdue' && st !== 'demo_scheduled') return false;
        var d = new Date(c.dueAt);
        return d >= start && d < end;
      });
    }

    function filterPlans(plans){
      var out = plans.slice();
      if (filterStatus && filterStatus !== 'all'){
        out = out.filter(function(p){
          var s = String(p.status||'').toLowerCase();
          if (filterStatus === 'due-today') return dueToday(p);
          return s === filterStatus;
        });
      }
      if (q && q.trim()){
        var qq = q.trim().toLowerCase();
        out = out.filter(function(p){
          var a = String(p.externalOrderName||'').toLowerCase();
          var b = String(p.externalOrderId||'').toLowerCase();
          var c = String(p.customerName||'').toLowerCase();
          var d = String(p.customerEmail||'').toLowerCase();
          return a.includes(qq) || b.includes(qq) || c.includes(qq) || d.includes(qq);
        });
      }
      return out;
    }

    function onRowClick(p){
      setSelected(p);
    }

    function closeModal(){
      setSelected(null);
    }

    
    function copyText(label, text){
      try{
        if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(String(text||''));
        } else {
          var ta=document.createElement('textarea'); ta.value=String(text||''); document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
        }
        alert(label + ' copied.');
      }catch(e){
        alert('Copy failed. Please copy manually.');
      }
    }

    function buildSetupLink(plan){
      if (!plan || !plan.publicToken) return '';
      var base=(cfg.apiBase||'').replace(/\/+$/,'');
      if (!base) return '';
      return base + '/storefront/plan/setup/' + plan.publicToken;
    }

    function buildCustomerLink(plan){
      if (!plan || !plan.id) return '';
      var base=(cfg.apiBase||'').replace(/\/+$/,'');
      if (!base) return '';
      return base + '/portal/' + plan.id;
    }

    async function refundInstallment(plan, charge){
      if (!plan || !charge) return;
      var ok = window.confirm('Refund this instalment? This will create a replacement scheduled payment to keep the plan balanced.');
      if (!ok) return;
      setActing(true); setErr(null);
      try{
        var r = await fetchJSON('/plans/' + encodeURIComponent(plan.id) + '/refund-charge', { method:'POST', data:{ chargeId: charge.id } });
        if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || 'Refund failed');
        load();
      }catch(e){
        setErr(String(e && e.message ? e.message : e));
      }finally{
        setActing(false);
      }
    }
	
async function doCancel(plan){
      if (!plan) return;
      var ok = window.confirm('Cancel this plan? This will cancel remaining scheduled payments.');
      if (!ok) return;

      setActing(true); setErr(null);
      try{
        var r = await fetchJSON('/plans/' + encodeURIComponent(plan.id) + '/cancel', { method:'POST', data:{} });
        if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || 'Cancel failed');
        // Woo order status is updated by the backend's plan-status webhook.
        closeModal();
        load();
      }catch(e){
        setErr(String(e && e.message ? e.message : e));
      }finally{
        setActing(false);
      }
    }

function updateCreate(k,v){
  setCreateForm(function(prev){ var n=Object.assign({},prev); n[k]=v; return n; });
}

async function submitManualCreate(){
  setActing(true); setErr(null);
  try{
    var total = parseInt(String(createForm.totalCents||'').replace(/[^0-9]/g,''),10);
    if (!total || total < 100) throw new Error('Enter a valid total amount (in cents).');
    if (!createForm.customerName || !createForm.customerEmail) throw new Error('Customer name and email are required.');

    var payload = {
      shopDomain: cfg.shopDomain,
      amountCents: total,
      currency: 'AUD',
      customerName: String(createForm.customerName),
      customerEmail: String(createForm.customerEmail),
      customerMobile: null,
      externalOrderId: 'manual-' + Date.now(),
      externalOrderName: 'Manual Plan',
      lineItems: [{ title: 'Manual Plan', quantity: 1, priceCents: total }],
      shippingAddress: {},
      shippingTitle: null,
      shippingPriceCents: 0,
      rawOrderJson: { manual: true, notes: String(createForm.notes||'') }
    };

    var r = await fetchJSON('/plans/manual-create', { method:'POST', data: payload });
    if (!r || !r.ok || !r.planUrl) throw new Error((r && (r.error||r.message)) || 'Create failed');

    copyText('Setup link', r.planUrl);
    setCreateOpen(false);
    setCreateForm({ totalCents:'', customerName:'', customerEmail:'', notes:'' });
    load();
  }catch(e){
    setErr(String(e && e.message ? e.message : e));
  }finally{
    setActing(false);
  }
}

    async function doDeletePending(plan){
      if (!plan) return;
      var ok = window.confirm('Delete this pending plan?');
      if (!ok) return;

      setActing(true); setErr(null);
      try{
        var r = await fetchJSON('/plans/' + encodeURIComponent(plan.id) + '/delete-pending', { method:'POST', data:{} });
        if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || 'Delete failed');
        // Woo order status is updated by the backend's plan-status webhook.
        closeModal();
        load();
      }catch(e){
        setErr(String(e && e.message ? e.message : e));
      }finally{
        setActing(false);
      }
    }

    var plans = (res && res.ok && Array.isArray(res.plans)) ? res.plans : [];
    var filtered = filterPlans(plans);

    function summaryTile(label, value){
      return h(Card, { className:'flexilay-tile' },
        h('div', { className:'flexilay-tile-label' }, label),
        h('div', { className:'flexilay-tile-value' }, value)
      );
    }

    return h('div', null,
      h(PageHeader, {
        title: 'Your Plans',
        actions: h('div', null,
          h(comps.Button, { isSecondary:true, isBusy:loading, disabled:loading, onClick: load }, 'Refresh')
        )
      }),

      err ? h(NoticeBar, { status: 'error' }, err) : null,

      // Summary (reuse /status)
      (statusRes && statusRes.ok) ? h('div', { className:'flexilay-plans-summary' },
        h('div', { className:'flexilay-grid flexilay-grid-4' },
        summaryTile('Active plans', statusRes.activePlans || 0),
        summaryTile('Outstanding', centsToMoney(statusRes.totalOutstanding, statusRes.currency || 'AUD')),
        summaryTile('Collected', centsToMoney(statusRes.totalCollected, statusRes.currency || 'AUD')),
        summaryTile('Due today', statusRes.todayDueCount || 0)
        )
      ) : null,

      // Filters
      h('div', { className:'flexilay-plans-filters' },
        h(Card, null,
        h('div', { className:'flexilay-row', style:{justifyContent:'space-between', width:'100%'} },
          h('div', { className:'flexilay-row' },
            h('input', {
              className:'flexilay-input',
              placeholder:'Search order #, name, email…',
              value: q,
              onChange: function(e){ setQ(e.target.value); }
            }),
            h('select', {
              className:'flexilay-select',
              value: filterStatus,
              onChange: function(e){ setFilterStatus(e.target.value); }
            },
              h('option', { value:'all' }, 'All'),
              h('option', { value:'active' }, 'Active'),
              h('option', { value:'completed' }, 'Completed'),
              h('option', { value:'overdue' }, 'Overdue'),
              h('option', { value:'draft' }, 'Draft'),
              h('option', { value:'cancelled' }, 'Cancelled'),
              h('option', { value:'demo' }, 'Demo'),
              h('option', { value:'due-today' }, 'Due today')
            )
          ),
          h('div', { className:'flexilay-small' }, filtered.length + ' plans')
        )
        )
      ),

      // Table
      h('div', { className:'flexilay-plans-table' },
        h(Card, null,
        (plans.length === 0)
          ? h(NoticeBar, { status:'info' }, 'No plans found yet. Create a test plan in demo mode to populate this list.')
          : h('table', { className:'widefat striped', style:{cursor:'pointer'} },
              h('thead', null, h('tr', null,
                h('th', null, 'Order'),
                h('th', null, 'Customer'),
                h('th', null, 'Status'),
                h('th', null, ''),
                h('th', null, 'Total'),
                h('th', null, 'Deposit'),
                h('th', null, 'Remaining'),
                h('th', null, 'Frequency'),
                h('th', null, 'Next charge')
              )),
              h('tbody', null,
                filtered.map(function(p){
                  return h('tr', { key:p.id, onClick:function(){ onRowClick(p); } },
                    h('td', null, (p.externalOrderName || p.externalOrderId || p.id)),
                    h('td', null, (p.customerName || '') + (p.customerEmail ? ' ('+p.customerEmail+')' : '')),
                    h('td', null, planStatusBadge(p)),
                    h('td', null, centsToMoney(p.totalAmount, p.currency)),
                    h('td', null, centsToMoney(p.depositAmount, p.currency)),
                    h('td', null, centsToMoney(p.remainingAmount, p.currency)),
                    h('td', null, String(p.frequency || '—')),
                    h('td', null, (function(){
  if (p.nextChargeAt) return fmtDate(p.nextChargeAt);

  var next = null;
  (p.charges||[]).forEach(function(c){
    var st = String(c.status||'').toLowerCase();
    if (st === 'scheduled' || st === 'overdue' || st === 'demo_scheduled') {
      var d = new Date(c.dueAt);
      if (!isNaN(d.getTime())) {
        if (!next || d < next) next = d;
      }
    }
  });

  return next ? next.toLocaleString() : '';
})())

                  );
                })
              )
            )
        )
      ),
	  
createOpen ? h(comps.Modal, {
  title: 'Create Manual Plan',
  onRequestClose: function(){ setCreateOpen(false); },
  shouldCloseOnClickOutside: true
},
  h('div', { className:'flexilay-modal' },
    h('div', { className:'flexilay-small' }, 'Create a manual FlexiLay plan without a Woo checkout. This generates a setup link you can send to the customer.'),
    h('div', { className:'flexilay-grid', style:{marginTop:12} },
      h('label', null, h('div', { className:'flexilay-small' }, 'Total (cents)'), h('input', { className:'flexilay-input', value:createForm.totalCents, onChange:function(e){ updateCreate('totalCents', e.target.value); }, placeholder:'e.g. 144800' })),
      h('label', null, h('div', { className:'flexilay-small' }, 'Customer name'), h('input', { className:'flexilay-input', value:createForm.customerName, onChange:function(e){ updateCreate('customerName', e.target.value); } })),
      h('label', null, h('div', { className:'flexilay-small' }, 'Customer email'), h('input', { className:'flexilay-input', value:createForm.customerEmail, onChange:function(e){ updateCreate('customerEmail', e.target.value); } })),
      h('label', null, h('div', { className:'flexilay-small' }, 'Notes (optional)'), h('input', { className:'flexilay-input', value:createForm.notes, onChange:function(e){ updateCreate('notes', e.target.value); } }))
    ),
    h('div', { className:'flexilay-row', style:{marginTop:16, justifyContent:'flex-end'} },
      h(comps.Button, { isSecondary:true, disabled:acting, onClick:function(){ setCreateOpen(false); } }, 'Cancel'),
      h(comps.Button, { isPrimary:true, isBusy:acting, disabled:acting, onClick: submitManualCreate }, 'Create & Copy Setup Link')
    )
  )
) : null,

      // Detail modal
      selected ? h(comps.Modal, {
        title: 'Plan details',
        onRequestClose: closeModal,
        shouldCloseOnClickOutside: true
      },
        h('div', { className:'flexilay-modal' },
          h('div', { className:'flexilay-modal-head' },
            h('div', null,
              h('div', { className:'flexilay-h3' }, 'Order ' + (selected.externalOrderName || selected.externalOrderId || selected.id)),
              h('div', { className:'flexilay-small' }, (selected.customerName || '') + (selected.customerEmail ? ' • ' + selected.customerEmail : ''))
            ),
            h('div', null, planStatusBadge(selected))
          ),

          h('div', { className:'flexilay-grid flexilay-grid-3', style:{marginTop:12} },
            summaryTile('Total', centsToMoney(selected.totalAmount, selected.currency)),
            summaryTile('Deposit', centsToMoney(selected.depositAmount, selected.currency)),
            summaryTile('Remaining', centsToMoney(selected.remainingAmount, selected.currency))
          ),

          h('div', { style:{marginTop:14} },
            h('div', { className:'flexilay-small' }, 'Schedule'),
            h('div', { className:'flexilay-row', style:{marginTop:6} },
              badge(String(selected.frequency || '—'), 'is-muted'),
              badge(String(selected.numberOfPayments || '—') + ' payments', 'is-muted'),
              selected.nextChargeAt ? badge('Next: ' + fmtDate(selected.nextChargeAt), 'is-muted') : null
            )
          ),

          h('div', { style:{marginTop:16} },
            h('div', { className:'flexilay-small' }, 'Charges'),
            h('table', { className:'widefat striped', style:{marginTop:8} },
              h('thead', null, h('tr', null,
                h('th', null, '#'),
                h('th', null, 'Due'),
                h('th', null, 'Amount'),
                h('th', null, 'Status'),
                h('th', null, '')
              )),
              h('tbody', null, (selected.charges || []).map(function(c){
                return h('tr', { key:c.id },
                  h('td', null, c.sequence),
                  h('td', null, fmtDate(c.dueAt)),
                  h('td', null, centsToMoney(c.amount, selected.currency)),
                  h('td', null, badge(c.status || '—', (String(c.status||'').includes('overdue')?'is-bad':(String(c.status||'').includes('paid')?'is-ok':'is-muted')))),
                  h('td', null,
                    (function(){
                      var st = String(c.status||'').toLowerCase();
                      var can = (c.sequence > 1) && (st === 'paid' || st === 'succeeded');
                      return can ? h(comps.Button, { isSecondary:true, disabled:acting, onClick:function(e){ if(e&&e.stopPropagation) e.stopPropagation(); refundInstallment(selected, c); } }, 'Refund') : '';
                    })()
                  )
                );
              }))
            )
          ),

          h('div', { className:'flexilay-row', style:{marginTop:16, justifyContent:'flex-end'} },
            h(comps.Button, { isSecondary:true, disabled: acting, onClick:function(){ copyText('Plan link', buildCustomerLink(selected)); } }, 'Copy plan link'),
            h(comps.Button, { isSecondary:true, disabled: acting, onClick:function(){ copyText('Setup link', buildSetupLink(selected)); } }, 'Copy setup link'),
            h(comps.Button, { isSecondary:true, onClick: closeModal, disabled: acting }, 'Close'),
            (function(){
              // No destructive action on final-state plans (the backend rejects
              // cancelling a completed plan with 409 anyway).
              var st = String(selected.status||'').toLowerCase();
              if (st === 'completed' || st === 'cancelled' || st === 'expired' || st === 'refunded' || st === 'deleted') return '';
              if (st === 'draft' || st === 'abandoned') {
                return h(comps.Button, { isDestructive:true, onClick:function(){ doDeletePending(selected); }, isBusy: acting, disabled: acting }, 'Delete pending');
              }
              return h(comps.Button, { isDestructive:true, onClick:function(){ doCancel(selected); }, isBusy: acting, disabled: acting }, 'Cancel plan');
            })()
          )
        )
      ) : null
    );
  }

// ---------------------------------------------------------------------------
// Checkout Look (v1.4.6) — the merchant's logo, square mark, background photo
// and brand colour on the FlexiLay-hosted checkout. The same panel as the
// FlexiLay dashboard's Settings → Checkout Look; every control saves on its
// own through flexilay/v1/branding* (never via the Save Settings button).
// ---------------------------------------------------------------------------
var BK_SOURCE_LABEL = {
  wordpress_rest: 'Detected from your WordPress site',
  site_scrape: 'Detected from your website',
  rendered_dom: 'Detected from your website',
  storefront_scrape: 'Detected from your storefront',
  shopify_storefront: 'Detected from your store',
  merchant: 'Uploaded by you',
  detected: 'Detected from your store'
};
function bkSourceLabel(src) {
  if (!src) return '';
  if (BK_SOURCE_LABEL[src]) return BK_SOURCE_LABEL[src];
  var first = String(src).split('+')[0];
  return BK_SOURCE_LABEL[first] || 'Detected from your website';
}
var BK_KEY_LABEL = { logoUrl: 'logo', squareLogoUrl: 'square mark', heroUrl: 'background photo', brandColor: 'brand colour', slogan: 'slogan' };
var BK_SLOTS = [
  { slot: 'logo',   name: 'Logo',             hint: 'Wide logo, transparent background works best' },
  { slot: 'square', name: 'Square mark',      hint: 'Used as the item thumbnail when there is no product photo' },
  { slot: 'hero',   name: 'Background photo', hint: 'Landscape photo behind the header' }
];

function CheckoutLook(props) {
  var brandingMode = props.brandingMode;
  var _a = useState(null), bk = _a[0], setBk = _a[1];
  var _b = useState({ msg: '', err: false }), status = _b[0], setStatus = _b[1];
  var _c = useState(false), busy = _c[0], setBusy = _c[1];
  var _d = useState('#2563eb'), hex = _d[0], setHex = _d[1];
  var _e = useState(''), source = _e[0], setSource = _e[1];
  var fileRefs = { logo: useRef(null), square: useRef(null), hero: useRef(null) };

  function errMsg(e) { return String(e && e.message ? e.message : (e || 'Request failed')); }
  function apply(r) {
    var b = r && r.branding;
    if (!b || typeof b !== 'object') return;
    setBk(b);
    setHex(b.brandColor || '#2563eb');
    setSource(b.sourceUrl || '');
  }
  function load() {
    return fetchJSON('/branding').then(function (r) {
      apply(r);
      setStatus({ msg: '', err: false });
    }).catch(function (e) {
      setStatus({ msg: 'Could not load checkout branding — ' + errMsg(e), err: true });
    });
  }
  useEffect(function () { load(); }, []);

  function post(path, data, busyMsg) {
    setBusy(true);
    setStatus({ msg: busyMsg || 'Saving…', err: false });
    return fetchJSON(path, { method: 'POST', data: data || {} }).then(function (r) {
      apply(r);
      setStatus({ msg: '', err: false });
      setBusy(false);
      return r;
    }).catch(function (e) {
      setStatus({ msg: errMsg(e), err: true });
      setBusy(false);
      return null;
    });
  }
  function upload(slot, file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setStatus({ msg: 'That file is over 5 MB — please use a smaller image.', err: true }); return; }
    if (typeof FileReader === 'undefined') { setStatus({ msg: 'Uploads are not supported in this browser.', err: true }); return; }
    var reader = new FileReader();
    reader.onload = function () {
      post('/branding/upload', { slot: slot, dataUrl: String(reader.result) }, 'Uploading…');
    };
    reader.onerror = function () { setStatus({ msg: 'Could not read that file.', err: true }); };
    reader.readAsDataURL(file);
  }
  function applyColor() {
    var v = String(hex || '').trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(v)) { setStatus({ msg: 'Colour must be a hex value like #0088f5', err: true }); return; }
    post('/branding', { brandColor: v });
  }
  function refresh() {
    post('/branding/refresh', {}, 'Reading your store — this can take up to a minute…').then(function (d) {
      if (!d) return;
      var r = d.refreshed || {};
      if (r.skipped === 'no_site_url') { setStatus({ msg: 'Nothing to read yet: this account has no website on file. Enter it above and press "Use this website", or upload your logo and photo.', err: true }); return; }
      if (r.skipped === 'fresh') { setStatus({ msg: 'Checked recently — nothing to do.', err: false }); return; }
      if (r.ok === false) { setStatus({ msg: 'We couldn’t read your store: ' + (r.error || 'site unreachable') + '. Check the website above, or upload your logo and photo.', err: true }); return; }
      var changed = (r.changed || []).map(function (k) { return BK_KEY_LABEL[k]; }).filter(Boolean);
      setStatus({ msg: changed.length ? 'Updated from your store: ' + changed.join(', ') + '.' : 'Read your store — nothing new to pull in. Anything you uploaded yourself is left as is.', err: false });
    });
  }
  function useWebsite() {
    var v = String(source || '').trim();
    post('/branding', { sourceUrl: v }).then(function (d) {
      if (!d) return;
      if (!v) { setStatus({ msg: 'Website cleared — we’ll read from your store address again.', err: false }); return; }
      refresh();
    });
  }

  var b = bk || {};
  var title = brandingMode === 'layaway' ? 'Put it on Lay-A-Way' : 'Put it on LayBy';
  var sourceHint = b.siteUrl
    ? 'Currently reading ' + b.siteUrl
    : 'We don’t have a website for this account yet — enter it above, or upload your logo and photo below.';
  var fetched = (b.auto && b.auto.fetchedAt)
    ? 'Last checked ' + new Date(b.auto.fetchedAt).toLocaleDateString()
    : ((b.auto && b.auto.lastError) ? 'Could not read your store last time — try refresh' : '');

  return h('div', { className: 'flexilay-bk' },
    h('h3', { className: 'flexilay-h3' }, 'Checkout Look'),
    h('p', { className: 'flexilay-small' }, 'Your logo, colour and a background photo on the customer payment page — picked up from your website automatically. Replace anything here; what you upload is never overwritten.'),

    h('div', { className: 'flexilay-bk-prev', style: { '--bk-brand': b.brandColor || '#2563eb' } },
      (b.hero && b.hero.url) ? h('img', { className: 'bg', alt: '', src: b.hero.url }) : null,
      (b.logo && b.logo.url)
        ? h('img', { className: 'lg', alt: b.storeName || '', src: b.logo.url })
        : h('span', { className: 'lgtxt' }, b.storeName || ''),
      h('div', { className: 'ttl' }, title),
      h('div', { className: 'sub' }, 'How the top of your checkout looks'),
      h('span', { className: 'swatch' }, h('i', null), h('span', null, b.brandColor || ''))
    ),

    h('div', { className: 'flexilay-bk-grid' },
      BK_SLOTS.map(function (d) {
        var s = b[d.slot] || {};
        return h('div', { className: 'flexilay-bk-tile', key: d.slot },
          h('div', { className: 'th' + (d.slot === 'hero' ? ' hero' : '') },
            s.url ? h('img', { src: s.url, alt: '' }) : h('span', { className: 'none' }, 'Nothing yet')
          ),
          h('div', null,
            h('div', { className: 'nm' }, d.name),
            h('div', { className: 'src' + (s.source === 'merchant' ? ' mine' : '') }, bkSourceLabel(s.source))
          ),
          h('div', { className: 'acts' },
            h(comps.Button, { isSecondary: true, isSmall: true, disabled: busy, onClick: function () { var el = fileRefs[d.slot].current; if (el) el.click(); } }, 'Replace'),
            (s.overridden && s.detectedAvailable)
              ? h(comps.Button, { isTertiary: true, isSmall: true, disabled: busy, onClick: function () { post('/branding/reset', { what: d.slot }, 'Restoring…'); } }, 'Use detected')
              : null
          ),
          h('input', {
            type: 'file',
            accept: 'image/png,image/jpeg,image/webp,image/svg+xml',
            ref: fileRefs[d.slot],
            style: { display: 'none' },
            'aria-label': d.name + ' file',
            onChange: function (e) { var f = e.target.files && e.target.files[0]; e.target.value = ''; upload(d.slot, f); }
          }),
          h('div', { className: 'flexilay-small' }, d.hint)
        );
      })
    ),

    h('div', { className: 'flexilay-bk-color' },
      h('span', { className: 'flexilay-small', style: { fontWeight: 600 } }, 'Brand colour'),
      h('input', { type: 'color', value: /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#2563eb', 'aria-label': 'Brand colour', onChange: function (e) { setHex(e.target.value); } }),
      h('input', { type: 'text', className: 'flexilay-num flexilay-mono', value: hex, maxLength: 7, 'aria-label': 'Brand colour hex', onChange: function (e) { setHex(e.target.value); } }),
      h(comps.Button, { isSecondary: true, isSmall: true, disabled: busy, onClick: applyColor }, 'Apply'),
      b.brandColorOverridden
        ? h(comps.Button, { isTertiary: true, isSmall: true, disabled: busy, onClick: function () { post('/branding/reset', { what: 'brandColor' }, 'Restoring…'); } }, 'Use detected')
        : null
    ),

    h('label', { className: 'flexilay-check', style: { marginTop: 10 } },
      h('input', { type: 'checkbox', checked: b.enabled !== false, disabled: busy || !bk, onChange: function (e) { post('/branding', { enabled: !!e.target.checked }); } }),
      h('span', null, 'Show my branding on the checkout')
    ),

    h('div', { style: { marginTop: 12 } },
      h('div', { className: 'flexilay-small', style: { fontWeight: 600, marginBottom: 4 } }, 'Website we read your branding from'),
      h('div', { className: 'flexilay-row' },
        h('input', { type: 'url', className: 'flexilay-input', placeholder: 'https://your-store.com', value: source, 'aria-label': 'Website to read branding from', onChange: function (e) { setSource(e.target.value); } }),
        h(comps.Button, { isSecondary: true, isSmall: true, disabled: busy, onClick: useWebsite }, 'Use this website')
      ),
      h('p', { className: 'flexilay-small', style: { marginTop: 4 } }, sourceHint)
    ),

    h('div', { className: 'flexilay-row', style: { marginTop: 10 } },
      h(comps.Button, { isSecondary: true, isSmall: true, disabled: busy, onClick: refresh }, 'Refresh from my store'),
      h('span', { className: 'flexilay-small' }, fetched)
    ),

    h('div', { className: 'flexilay-bk-status' + (status.err ? ' is-err' : '') }, status.msg || '')
  );
}

function Settings() {
  var _a = useState(null), data = _a[0], setData = _a[1];
  var _b = useState(null), err = _b[0], setErr = _b[1];
  var _c = useState(false), saving = _c[0], setSaving = _c[1];

  var _d = useState({
    passFeesToCustomer: false,
    // FlexiLay all-in fee (server's fee.model "allin-2026"): who pays it — store | half | customer.
    feeModel: 'flat',
    feeSplit: 'store',
    feeRates: [],
    depositEnabled: true,
    depositMin: 10,
    depositMax: 50,
    freqWeekly: true,
    freqFortnightly: true,
    freqMonthly: true,
    paymentsEnabled: true,
    minPayments: 4,
    maxPayments: 12,
    demoEnabled: false,
    demoDurationMins: 60,
    demoUntil: ""
  }), form = _d[0], setForm = _d[1];

  var _e = useState(!!cfg.enableCrisp), enableCrisp = _e[0], setEnableCrisp = _e[1];

  // Customer-facing branding mode. FlexiLay owns this setting (settings.branding.mode);
  // WooCommerce stores may pick LayBy or Lay-A-Way.
  var _f = useState('layby'), brandingMode = _f[0], setBrandingMode = _f[1];

  function load() {
    setErr(null);
    return fetchJSON('/settings').then(function (r) {
      setData(r);

      var s = (r && r.settings) ? r.settings : (r && r.ok && r.data && r.data.settings ? r.data.settings : null);
      if (!s || typeof s !== 'object') return r;

      var passFees = (s.passFeesToCustomer === true);
      var fee = (r && r.fee && typeof r.fee === 'object') ? r.fee : {};
      var feeModel = fee.model === 'allin-2026' ? 'allin-2026' : 'flat';
      var feeSplit = (['store', 'half', 'customer'].indexOf(fee.split) >= 0) ? fee.split : (passFees ? 'customer' : 'store');
      var feeRates = Array.isArray(fee.rates) ? fee.rates : [];

      var dep = (s.deposit && typeof s.deposit === 'object') ? s.deposit : {};
      var depEnabled = (dep.enabled !== false);
      var depMin = (typeof dep.min === 'number') ? dep.min : 10;
      var depMax = (typeof dep.max === 'number') ? dep.max : 50;

      var f = (s.frequencies && typeof s.frequencies === 'object') ? s.frequencies : {};
      var w = (f.weekly !== false);
      var fn = (f.fortnightly !== false);
      var m = (f.monthly !== false);

      var p = (s.payments && typeof s.payments === 'object') ? s.payments : {};
      var pEnabled = (p.enabled !== false);
      var pMin = (typeof p.min === 'number') ? p.min : 4;
      var pMax = (typeof p.max === 'number') ? p.max : 12;

      var br = (s.branding && typeof s.branding === 'object') ? s.branding : {};
      setBrandingMode(br.mode === 'layaway' ? 'layaway' : 'layby');

      var dm = (s.demoMode && typeof s.demoMode === 'object') ? s.demoMode : {};
      var dmEnabled = !!dm.enabled;
      var dmUntil = dm.until ? String(dm.until) : "";

      var demoExpired = false;
      if (dmEnabled && dmUntil) {
        var t = new Date(dmUntil);
        if (!isNaN(t.getTime()) && t.getTime() <= Date.now()) demoExpired = true;
      }
      if (demoExpired) {
        dmEnabled = false;
        dmUntil = "";
        fetchJSON('/settings', { method:'POST', data:{ settings: Object.assign({}, s, { demoMode:{ enabled:false, until:null } }) } })
          .then(function(){})
          .catch(function(){});
      }

      window.__FLEXILAY_DEMO_LOADED_ENABLED = dmEnabled;

      setForm(function(prev){
        return Object.assign({}, prev, {
          passFeesToCustomer: passFees,
          feeModel: feeModel,
          feeSplit: feeSplit,
          feeRates: feeRates,
          depositEnabled: depEnabled,
          depositMin: depMin,
          depositMax: depMax,
          freqWeekly: w,
          freqFortnightly: fn,
          freqMonthly: m,
          paymentsEnabled: pEnabled,
          minPayments: pMin,
          maxPayments: pMax,
          demoEnabled: dmEnabled,
          demoUntil: dmUntil || "",
        });
      });

      return r;
    }).catch(function (e) {
      setErr(String(e && e.message ? e.message : e));
    });
  }

  useEffect(function () { load(); }, []);

  function update(k, v) {
    setForm(function (prev) {
      var next = Object.assign({}, prev);
      next[k] = v;
      return next;
    });
  }

  function save() {
    setSaving(true);
    setErr(null);

    var allinFee = form.feeModel === 'allin-2026';
    var feeSplit = allinFee ? form.feeSplit : (form.passFeesToCustomer ? 'customer' : 'store');
    var settings = {
      passFeesToCustomer: feeSplit === 'customer',
      feeSplit: feeSplit,
      deposit: { enabled: !!form.depositEnabled, min: Number(form.depositMin || 10), max: Number(form.depositMax || 50) },
      frequencies: { weekly: !!form.freqWeekly, fortnightly: !!form.freqFortnightly, monthly: !!form.freqMonthly },
      payments: { enabled: !!form.paymentsEnabled, min: Number(form.minPayments || 4), max: Number(form.maxPayments || 12) },
      branding: { mode: brandingMode === 'layaway' ? 'layaway' : 'layby' },
      demoMode: { enabled: !!form.demoEnabled, until: null },
    };

    var wasDemoEnabled = !!window.__FLEXILAY_DEMO_LOADED_ENABLED;
    var willDemoEnabled = !!settings.demoMode.enabled;

    if (willDemoEnabled && !wasDemoEnabled) {
      var typed = String(prompt("Type DEMO to enable transaction-free Demo mode for this merchant.") || "").trim().toUpperCase();
      if (typed !== "DEMO") {
        setSaving(false);
        setErr("Demo mode not enabled (confirmation failed).");
        return;
      }
    }

    if (willDemoEnabled) {
      var mins = Math.max(1, Number(form.demoDurationMins || 60));
      var until = new Date(Date.now() + mins * 60 * 1000);
      settings.demoMode.until = until.toISOString();
    } else {
      settings.demoMode.until = null;
    }

    fetchJSON('/settings', { method:'POST', data: { settings: settings } })
      .then(function (r) {
        setSaving(false);
        setData(r);
        fetchJSON('/crisp', { method:'POST', data:{ enabled: !!enableCrisp } }).catch(function(){});
        load();
      })
      .catch(function (e) {
        setSaving(false);
        setErr(String(e && e.message ? e.message : e));
      });
  }

  function formatUntil(iso) {
    if (!iso) return "—";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleString();
  }

  return h('div', null,
    h(PageHeader, {
      title: 'FlexiLay Settings',
      actions: h('div', null,
        h(comps.Button, { isSecondary: true, onClick: load, disabled: saving }, 'Refresh'),
        h('span', { style: { display: 'inline-block', width: 8 } }),
        h(comps.Button, { isPrimary: true, onClick: save, isBusy: saving, disabled: saving }, 'Save Settings')
      )
    }),

    err ? h(NoticeBar, { status: 'error' }, err) : null,

    h('div', { className:'flexilay-settings-section' },
      h(Card, null,
        h('h3', { className:'flexilay-h3' }, 'Configure FlexiLay for WooCommerce'),
        h('p', { className:'flexilay-p' }, 'These settings control how FlexiLay plans are offered at checkout (deposit range, allowed frequencies, number of payments, fees, and demo mode).')
      )
    ),

    h('div', { className:'flexilay-settings-section' },
      h('div', { className: 'flexilay-grid flexilay-grid-2' },
        h(Card, null,
          h('h3', { className: 'flexilay-h3' }, 'Fees'),
          form.feeModel === 'allin-2026'
            ? h('div', null,
                h('p', { className:'flexilay-small' }, 'One all-inclusive rate covers card processing and the service fee, set by the order total. Choose who pays it.'),
                [['store', 'Absorb', 'You pay the fee. It comes out of the deposit payout; your customer pays the order total only.'],
                 ['half', 'Share', 'You and your customer each pay half. Their half is spread across their payments.'],
                 ['customer', 'Pass on', 'Your customer pays the fee, spread across their payments.']].map(function (o) {
                  return h('label', { className: 'flexilay-check', key: o[0] },
                    h('input', { type: 'radio', name: 'flexilay_fee_split', checked: form.feeSplit === o[0], onChange: function(){ update('feeSplit', o[0]); } }),
                    h('span', null, h('strong', null, o[1]), ' \u2014 ' + o[2])
                  );
                }),
                form.feeRates.length
                  ? h('table', { className: 'flexilay-rates', style: { marginTop: 8, borderCollapse: 'collapse' } },
                      h('thead', null, h('tr', null, h('th', { style:{ textAlign:'left', paddingRight:16 } }, 'Order total'), h('th', { style:{ textAlign:'right' } }, 'Rate'))),
                      h('tbody', null, form.feeRates.map(function (r, i, all) {
                        var amt = '$' + Math.round(r.orderCents / 100).toLocaleString('en-AU');
                        var label = i === 0 ? amt + ' or less' : (i === all.length - 1 ? amt + ' and up' : amt);
                        return h('tr', { key: r.orderCents }, h('td', { style:{ paddingRight:16 } }, label), h('td', { style:{ textAlign:'right' } }, String(Number(r.ratePct)) + '%'));
                      }))
                    )
                  : null
              )
            : h('label', { className: 'flexilay-check' },
                h('input', { type: 'checkbox', checked: !!form.passFeesToCustomer, onChange: function(){ update('passFeesToCustomer', !form.passFeesToCustomer); } }),
                h('span', null, 'Charge the customer one service fee on their first payment (FlexiLay fee + card processing, shown as a single service fee line)')
              ),

          h('div', { style:{height:12} }),
          h('h3', { className: 'flexilay-h3' }, 'Checkout Branding'),
          h('div', { className:'flexilay-row', style:{ marginTop: 6 } },
            h('label', { className:'flexilay-check' },
              h('input', { type:'radio', name:'flexilay_branding_mode', checked: brandingMode === 'layby', onChange: function(){ setBrandingMode('layby'); } }),
              h('span', null, 'LayBy')
            ),
            h('label', { className:'flexilay-check' },
              h('input', { type:'radio', name:'flexilay_branding_mode', checked: brandingMode === 'layaway', onChange: function(){ setBrandingMode('layaway'); } }),
              h('span', null, 'Lay-A-Way')
            )
          ),
          h('p', { className:'flexilay-small' }, 'The wording and logo customers see at checkout and on their FlexiLay plan pages.'),

          h('div', { style:{height:12} }),
          h('h3', { className: 'flexilay-h3' }, 'Add FlexiLay Support'),
          h('label', { className:'flexilay-check' },
            h('input', { type:'checkbox', checked: !!enableCrisp, onChange: function(){ setEnableCrisp(!enableCrisp); } }),
            h('span', null, 'Enable Support Chat (Crisp)')
          ),
          h('p', { className:'flexilay-small' }, 'Adds the FlexiLay support chat bubble to FlexiLay admin pages. Only your shop domain is shared for support context.')
        ),

        h(Card, null,
          h('h3', { className: 'flexilay-h3' }, 'Plan parameters'),

          h('label', { className: 'flexilay-check' },
            h('input', { type: 'checkbox', checked: !!form.depositEnabled, onChange: function(){ update('depositEnabled', !form.depositEnabled); } }),
            h('span', null, 'Specify deposit range')
          ),

          h('div', { className: 'flexilay-row', style: { marginTop: 8 } },
            h('span', { className: 'flexilay-small' }, 'Min %'),
            h('input', { type:'number', min:0, max:100, value: String(form.depositMin), onChange: function(e){ update('depositMin', e.target.value); }, className:'flexilay-num' }),
            h('span', { className: 'flexilay-small' }, 'Max %'),
            h('input', { type:'number', min:0, max:100, value: String(form.depositMax), onChange: function(e){ update('depositMax', e.target.value); }, className:'flexilay-num' })
          ),

          h('div', { style: { height: 12 } }),
          h('div', { className: 'flexilay-small' }, 'Allowed payment frequencies'),
          h('div', { className: 'flexilay-grid flexilay-grid-3', style: { marginTop: 6 } },
            h('label', { className: 'flexilay-check' }, h('input', { type:'checkbox', checked: !!form.freqWeekly, onChange: function(){ update('freqWeekly', !form.freqWeekly); } }), h('span', null, 'Weekly')),
            h('label', { className: 'flexilay-check' }, h('input', { type:'checkbox', checked: !!form.freqFortnightly, onChange: function(){ update('freqFortnightly', !form.freqFortnightly); } }), h('span', null, 'Fortnightly')),
            h('label', { className: 'flexilay-check' }, h('input', { type:'checkbox', checked: !!form.freqMonthly, onChange: function(){ update('freqMonthly', !form.freqMonthly); } }), h('span', null, 'Monthly'))
          ),

          h('div', { style: { height: 12 } }),
          h('label', { className: 'flexilay-check' },
            h('input', { type: 'checkbox', checked: !!form.paymentsEnabled, onChange: function(){ update('paymentsEnabled', !form.paymentsEnabled); } }),
            h('span', null, 'Specify min / max payments')
          ),

          h('div', { className: 'flexilay-row', style: { marginTop: 8 } },
            h('span', { className: 'flexilay-small' }, 'Min'),
            h('input', { type:'number', min:1, max:52, value: String(form.minPayments), onChange: function(e){ update('minPayments', e.target.value); }, className:'flexilay-num' }),
            h('span', { className: 'flexilay-small' }, 'Max'),
            h('input', { type:'number', min:1, max:52, value: String(form.maxPayments), onChange: function(e){ update('maxPayments', e.target.value); }, className:'flexilay-num' })
          )
        )
      )
    ),

    h('div', { className:'flexilay-settings-section' },
      h(Card, null,
        h(CheckoutLook, { brandingMode: brandingMode })
      )
    ),

    h('div', { className:'flexilay-settings-section' },
      h(Card, null,
        h('h3', { className: 'flexilay-h3' }, 'Test Mode (no payments at checkout)'),
        h('div', { className: 'flexilay-warning' },
          h('div', { className: 'flexilay-warning-title' }, '⚠ Transaction-free testing'),
          h('div', { className: 'flexilay-small' }, 'When enabled, customers can create plans and complete checkout without any real Stripe charge. Use for testing only.')
        ),

        h('label', { className: 'flexilay-check' },
          h('input', { type: 'checkbox', checked: !!form.demoEnabled, onChange: function(){ update('demoEnabled', !form.demoEnabled); } }),
          h('span', null, 'Enable demo mode (no real payments)')
        ),

        h('div', { className: 'flexilay-row', style: { marginTop: 10 } },
          h('span', { className: 'flexilay-small' }, 'Auto-disable after'),
          h('select', { value: String(form.demoDurationMins || 60), onChange: function(e){ update('demoDurationMins', Number(e.target.value || 60)); } },
            h('option', { value: '15' }, '15 minutes'),
            h('option', { value: '60' }, '1 hour'),
            h('option', { value: '240' }, '4 hours'),
            h('option', { value: '1440' }, '24 hours')
          ),
          h('span', { className: 'flexilay-small' }, 'Current expiry:'),
          h('span', { className: 'flexilay-mono' }, formatUntil(form.demoUntil))
        )
      )
    )
  );
}
                                                            
function App() {
    var pageMatch = (window.location.search || '').match(/page=([^&]+)/);
    var page = pageMatch ? pageMatch[1] : 'flexilay';

    var view = Overview;
    if (page === 'flexilay-onboarding') view = Onboarding;
    if (page === 'flexilay-overview' || page === 'flexilay') view = Overview;
    if (page === 'flexilay-plans') view = Plans;
    if (page === 'flexilay-settings') view = Settings;

    return h('div', { className: 'flexilay-admin-root' }, h(view), h(SupportFooter));
  }

  var root = document.querySelector('#flexilay-admin-app .flexilay-admin-shell') || document.getElementById('flexilay-admin-app');
  if (!root) return;

  el.render(h(ErrorBoundary, null, h(App)), root);
})();
