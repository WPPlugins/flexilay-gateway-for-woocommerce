( function () {
	var wc = window.wc || {};
	var registry = wc.wcBlocksRegistry || wc.blocksRegistry;
	if ( ! registry || ! registry.registerPaymentMethod ) {
		return;
	}
	var settingsApi = ( wc.wcSettings && wc.wcSettings.getSetting ) ? wc.wcSettings : ( window.wcSettings || null );
	var getSetting = settingsApi && settingsApi.getSetting ? settingsApi.getSetting : function () { return {}; };

	var settings = getSetting( 'flexilay_data', {} ) || {};
	var title = settings.title || 'FlexiLay';
	var description = settings.description || '';

	var el = ( window.wp && window.wp.element && window.wp.element.createElement ) ? window.wp.element.createElement : null;
	if ( ! el ) {
		return;
	}

	var Content = function () {
		return el(
			'div',
			{ className: 'wc-block-components-payment-method__description' },
			description
		);
	};

	// The lockup beside the method name. Blocks has no `icons` property: the
	// convention is a label component, and PaymentMethodLabel takes text + icon.
	var Label = function ( props ) {
		var comps = props && props.components;
		var icon = settings.logoUrl
			? el( 'img', {
				src: settings.logoUrl,
				alt: settings.logoAlt || title,
				style: { maxHeight: '28px', width: 'auto', marginLeft: '6px', verticalAlign: 'middle' },
			} )
			: null;
		if ( comps && comps.PaymentMethodLabel ) {
			return el( comps.PaymentMethodLabel, { text: title, icon: icon } );
		}
		// Older Blocks builds do not expose PaymentMethodLabel — render the pair
		// ourselves rather than silently dropping the logo.
		return el( 'span', { className: 'wc-block-components-payment-method-label' }, title, icon );
	};

	registry.registerPaymentMethod( {
		name: 'flexilay',
		label: el( Label, null ),
		ariaLabel: title,
		content: el( Content, null ),
		edit: el( Content, null ),
		editor: el( Content, null ),
		canMakePayment: function () { return true; },
		supports: { features: [ 'products' ] },
	} );

	window.__flexilayBlocksRegistered = true;
} )();
