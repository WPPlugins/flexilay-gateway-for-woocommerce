<?php
/**
 * WooCommerce Blocks integration for FlexiLay gateway.
 *
 * This file MUST NOT fatal if Woo Blocks packages are unavailable (older WooCommerce versions,
 * or blocks plugin not installed). We guard all Blocks-only classes.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! class_exists( '\Automattic\WooCommerce\Blocks\Payments\Integrations\AbstractPaymentMethodType' ) ) {
	// Blocks not available; keep plugin activation safe.
	if ( ! class_exists( 'Flexilay_Blocks' ) ) {
		final class Flexilay_Blocks {
			public static function init(): void {
				// no-op
			}
		}
	}
	return;
}

use Automattic\WooCommerce\Blocks\Payments\Integrations\AbstractPaymentMethodType;

final class FlexiLay_Blocks_Payment_Method extends AbstractPaymentMethodType {

	/** @var string */
	protected $name = 'flexilay';

	/** @var array */
	protected $settings = array();

	public function initialize() {
		$this->settings = get_option( 'woocommerce_flexilay_settings', array() );
	}

	public function is_active() {
		$enabled = $this->settings['enabled'] ?? 'no';

		// Woo stores checkbox values differently across versions: 'yes', '1', 'on', true.
		if ( is_bool( $enabled ) ) {
			return $enabled;
		}
		$enabled = strtolower( (string) $enabled );
		return in_array( $enabled, array( 'yes', '1', 'on', 'true' ), true );
	}

	public function get_payment_method_script_handles() {
		$handle = 'flexilay-gateway-blocks';

		wp_register_script(
			$handle,
			plugins_url( '../assets/js/blocks.js', __FILE__ ),
			array( 'wc-blocks-registry', 'wc-settings', 'wp-element', 'wp-i18n' ),
			defined( 'FLEXILAY_WOO_PLUGIN_VERSION' ) ? FLEXILAY_WOO_PLUGIN_VERSION : null,
			true
		);

		return array( $handle );
	}

	public function get_payment_method_data() {
		$title       = $this->settings['title'] ?? __( 'FlexiLay', 'flexilay-gateway-for-woocommerce' );
		$description = $this->settings['description'] ?? __( 'Choose your deposit and payment schedule with FlexiLay.', 'flexilay-gateway-for-woocommerce' );
		// Blocks is a separate registration from the classic gateway: setting
		// $this->icon does nothing here, so the URL has to be handed to the JS.
		$mode     = Flexilay_Woo_Options::get_branding_mode();
		$logo     = plugins_url( 'assets/img/' . $mode . '-powered-by-flexilay.png', FLEXILAY_WOO_PLUGIN_FILE );
		$logo_alt = 'layaway' === $mode
			? __( 'Lay-A-Way powered by FlexiLay', 'flexilay-gateway-for-woocommerce' )
			: __( 'LayBy powered by FlexiLay', 'flexilay-gateway-for-woocommerce' );

		return array(
			'title'       => $title,
			'description' => $description,
			'logoUrl'     => $logo,
			'logoAlt'     => $logo_alt,
			'supports'    => array(
				'features' => array( 'products' ),
			),
		);
	}
}

if ( ! class_exists( 'Flexilay_Blocks' ) ) {
	final class Flexilay_Blocks {
		public static function init(): void {
			add_action( 'woocommerce_blocks_loaded', array( __CLASS__, 'register_payment_method' ) );
		}

		public static function register_payment_method(): void {
			if ( ! class_exists( '\Automattic\WooCommerce\Blocks\Payments\PaymentMethodRegistry' ) ) {
				return;
			}
			add_action(
				'woocommerce_blocks_payment_method_type_registration',
				function ( $payment_method_registry ) {
					try {
						$payment_method_registry->register( new FlexiLay_Blocks_Payment_Method() );
					} catch ( \Throwable $e ) {
						// Never let a registration failure break the whole checkout: without
						// FlexiLay the customer can still pay another way, but a fatal here
						// would take the block checkout down entirely. Surface it when
						// debugging is on so it is not invisible to us.
						if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
							error_log( 'FlexiLay: Blocks payment method registration failed: ' . $e->getMessage() ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log
						}
					}
				}
			);
		}
	}
}
