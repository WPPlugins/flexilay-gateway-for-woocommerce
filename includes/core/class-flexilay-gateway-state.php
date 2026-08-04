<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit; }

/**
 * Tracks whether the FlexiLay payment gateway is enabled at checkout, keeps
 * the FlexiLay backend informed, and flips the gateway on automatically the
 * first time onboarding completes (paired + Stripe connected + docs done).
 *
 * The auto-enable is once-only: after it has fired (or after the merchant
 * saves gateway settings themselves), a manual disable is always respected.
 */
final class Flexilay_Woo_Gateway_State {

	/** WooCommerce's own settings option for our gateway (id "flexilay"). */
	const GATEWAY_OPTION = 'woocommerce_flexilay_settings';

	public static function init(): void {
		// Fires after the merchant saves our gateway's settings in
		// WooCommerce → Settings → Payments — report the (possibly changed)
		// enabled state immediately, and treat the save as a deliberate
		// choice so auto-enable never overrides it later.
		add_action( 'woocommerce_update_options_payment_gateways_flexilay', array( __CLASS__, 'on_gateway_settings_saved' ), 20 );
	}

	public static function is_gateway_enabled(): bool {
		$settings = get_option( self::GATEWAY_OPTION, array() );
		return is_array( $settings ) && isset( $settings['enabled'] ) && 'yes' === $settings['enabled'];
	}

	private static function set_gateway_enabled( bool $enabled ): void {
		$settings = get_option( self::GATEWAY_OPTION, array() );
		if ( ! is_array( $settings ) ) {
			$settings = array();
		}
		$settings['enabled'] = $enabled ? 'yes' : 'no';
		update_option( self::GATEWAY_OPTION, $settings );
	}

	public static function on_gateway_settings_saved(): void {
		// A manual save (either direction) locks out future auto-enables.
		Flexilay_Woo_Options::set( 'gateway_auto_enable_done', time() );
		self::report_current_state( true );
	}

	/**
	 * Auto-enable the gateway the first time backend status shows onboarding
	 * is fully complete. $status is the /api/merchant/status response.
	 */
	public static function maybe_auto_enable( array $status ): void {
		if ( self::is_gateway_enabled() ) {
			return;
		}
		if ( Flexilay_Woo_Options::get( 'gateway_auto_enable_done', '' ) !== '' ) {
			return; // already fired once, or merchant has saved settings manually
		}
		$complete = ! empty( $status['paired'] )
			&& ! empty( $status['stripeConnected'] )
			&& ! empty( $status['onboardingCompleted'] );
		if ( ! $complete ) {
			return;
		}

		self::set_gateway_enabled( true );
		Flexilay_Woo_Options::set( 'gateway_auto_enable_done', time() );
		self::report_current_state( true );
	}

	/**
	 * Tell the FlexiLay backend whether the gateway is enabled. Skipped until
	 * the store is paired (the endpoint requires an approved merchant), and —
	 * unless $force — when the last successfully reported value is unchanged.
	 */
	public static function report_current_state( bool $force = false ): void {
		if ( trim( (string) Flexilay_Woo_Options::get_api_key() ) === '' ) {
			return;
		}

		$enabled = self::is_gateway_enabled();
		$current = $enabled ? '1' : '0';
		$last    = (string) Flexilay_Woo_Options::get( 'gateway_last_reported', '' );
		if ( ! $force && $last === $current ) {
			return;
		}

		$out = Flexilay_Woo_Node_Client::request(
			'POST',
			'/api/merchant/gateway-status',
			array(
				'body' => array(
					'enabled'       => $enabled,
					'pluginVersion' => defined( 'FLEXILAY_WOO_PLUGIN_VERSION' ) ? FLEXILAY_WOO_PLUGIN_VERSION : '',
				),
			)
		);

		if ( is_array( $out ) && ! empty( $out['ok'] ) ) {
			Flexilay_Woo_Options::set( 'gateway_last_reported', $current );
		}
	}
}
