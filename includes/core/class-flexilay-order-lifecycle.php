<?php
if ( ! defined( 'ABSPATH' ) ) { exit; }

/**
 * Order lifecycle glue between WooCommerce and the FlexiLay backend.
 *
 * - Empties the cart when the customer lands on the order-received page after
 *   completing FlexiLay plan setup (belt-and-braces alongside WooCommerce
 *   core's own cart clearing).
 * - Notifies the FlexiLay backend when a FlexiLay order dies on the Woo side
 *   (unpaid-order auto-cancel per the store's Hold Stock setting, or a manual
 *   cancel in wp-admin) so the unpaid plan is cancelled and the customer's
 *   setup link + reminder emails stop. FlexiLay deliberately does NOT extend
 *   Woo's unpaid-order window — the store's Hold Stock setting governs how
 *   long customers have to complete plan setup.
 */
final class Flexilay_Woo_Order_Lifecycle {

	/**
	 * Set by the plan-status webhook handler for the duration of its request so
	 * that order status changes IT makes don't echo a cancel back to the
	 * backend that just told us about it.
	 *
	 * @var bool
	 */
	public static $suppress_notify = false;

	public static function init() : void {
		add_action( 'woocommerce_thankyou_flexilay', array( __CLASS__, 'empty_cart_on_thankyou' ) );
		add_action( 'woocommerce_order_status_cancelled', array( __CLASS__, 'notify_backend_order_dead' ) );
		add_action( 'woocommerce_order_status_failed', array( __CLASS__, 'notify_backend_order_dead' ) );
	}

	/**
	 * The customer returns from FlexiLay plan setup to Woo's order-received
	 * page. WooCommerce core clears the cart there when the order key matches;
	 * this covers themes/setups where that doesn't fire.
	 */
	public static function empty_cart_on_thankyou( $order_id ) : void {
		if ( function_exists( 'WC' ) && WC()->cart && ! WC()->cart->is_empty() ) {
			WC()->cart->empty_cart();
		}
	}

	/**
	 * A FlexiLay order was cancelled or failed on the Woo side. Tell the
	 * backend so the unpaid plan is cancelled (dead setup link, no reminder
	 * emails). If the plan already has payments the backend refuses (409) and
	 * we surface that mismatch to the merchant as an order note.
	 */
	public static function notify_backend_order_dead( $order_id ) : void {
		if ( self::$suppress_notify ) {
			return; // this status change came from the FlexiLay webhook itself
		}

		$order = wc_get_order( $order_id );
		if ( ! $order || $order->get_payment_method() !== 'flexilay' ) {
			return;
		}

		$plan_id = (string) $order->get_meta( '_flexilay_plan_id' );
		if ( $plan_id === '' ) {
			return; // pre-1.4.0 order, or draft creation never completed
		}

		// Known fully-paid plans have nothing to cancel.
		if ( (string) $order->get_meta( '_flexilay_status' ) === 'completed' ) {
			return;
		}

		$api_base = Flexilay_Woo_Options::get_api_base();
		$api_key  = Flexilay_Woo_Options::get_api_key();
		if ( $api_base === '' || $api_key === '' ) {
			return;
		}

		$resp = wp_remote_post(
			$api_base . '/api/plans/' . rawurlencode( $plan_id ) . '/external-cancel',
			array(
				'timeout' => 10,
				'headers' => array(
					'Content-Type'       => 'application/json',
					'X-Flexilay-Shop'    => Flexilay_Woo_Options::get_shop_domain(),
					'X-Flexilay-Api-Key' => $api_key,
				),
				'body'    => wp_json_encode( array( 'reason' => current_action() ) ),
			)
		);

		if ( is_wp_error( $resp ) ) {
			if ( defined( 'WP_DEBUG_LOG' ) && WP_DEBUG_LOG ) {
				error_log( '[FlexiLay] external-cancel notify failed: ' . $resp->get_error_message() ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log -- guarded by WP_DEBUG_LOG for support diagnostics only
			}
			return;
		}

		$code = (int) wp_remote_retrieve_response_code( $resp );
		if ( $code === 409 ) {
			$order->add_order_note( __( 'FlexiLay: this plan already has successful payments and was NOT cancelled — please review it in the FlexiLay dashboard.', 'flexilay-gateway-for-woocommerce' ) );
		} elseif ( $code >= 200 && $code < 300 ) {
			$order->add_order_note( __( 'FlexiLay: unpaid payment plan cancelled to match this order.', 'flexilay-gateway-for-woocommerce' ) );
		}
	}
}
