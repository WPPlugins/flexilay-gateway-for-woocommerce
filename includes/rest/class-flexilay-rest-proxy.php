<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit; }

final class Flexilay_Woo_Rest_Proxy {

	public static function init(): void {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
	}

	public static function register_routes(): void {
		// --- Admin-authenticated endpoints (require manage_woocommerce) ---
		register_rest_route(
			'flexilay/v1',
			'/status',
			array(
				'methods'             => 'GET',
				'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
				'callback'            => array( __CLASS__, 'status' ),
			)
		);
		register_rest_route(
			'flexilay/v1',
			'/onboarding/complete',
			array(
				'methods'             => 'POST',
				'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
				'callback'            => array( __CLASS__, 'onboarding_complete' ),
			)
		);
		register_rest_route(
			'flexilay/v1',
			'/plans',
			array(
				'methods'             => 'GET',
				'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
				'callback'            => array( __CLASS__, 'plans' ),
			)
		);
		register_rest_route(
			'flexilay/v1',
			'/plans/(?P<id>[A-Za-z0-9_-]+)/cancel',
			array(
				'methods'             => 'POST',
				'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
				'callback'            => array( __CLASS__, 'plan_cancel' ),
			)
		);
		register_rest_route(
			'flexilay/v1',
			'/plans/(?P<id>[A-Za-z0-9_-]+)/delete-pending',
			array(
				'methods'             => 'POST',
				'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
				'callback'            => array( __CLASS__, 'plan_delete_pending' ),
			)
		);
		register_rest_route(
			'flexilay/v1',
			'/plans/manual-create',
			array(
				'methods'             => 'POST',
				'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
				'callback'            => array( __CLASS__, 'plan_manual_create' ),
			)
		);
		register_rest_route(
			'flexilay/v1',
			'/plans/(?P<id>[A-Za-z0-9_-]+)/refund-charge',
			array(
				'methods'             => 'POST',
				'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
				'callback'            => array( __CLASS__, 'plan_refund_charge' ),
			)
		);
		register_rest_route(
			'flexilay/v1',
			'/crisp',
			array(
				'methods'             => 'POST',
				'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
				'callback'            => array( __CLASS__, 'set_crisp' ),
			)
		);
		register_rest_route(
			'flexilay/v1',
			'/legal',
			array(
				'methods'             => 'GET',
				'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
				'callback'            => array( __CLASS__, 'get_legal' ),
			)
		);
		register_rest_route(
			'flexilay/v1',
			'/settings',
			array(
				array(
					'methods'             => 'GET',
					'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
					'callback'            => array( __CLASS__, 'get_settings' ),
				),
				array(
					'methods'             => 'POST',
					'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
					'callback'            => array( __CLASS__, 'post_settings' ),
					'args'                => array( 'settings' => array( 'required' => true ) ),
				),
			)
		);
		// Checkout Look (logo, square mark, background photo, brand colour on
		// the FlexiLay-hosted checkout). Thin pass-throughs to the FlexiLay
		// account's /api/merchant/branding endpoints — the backend owns the
		// images and every control saves immediately on its own.
		register_rest_route(
			'flexilay/v1',
			'/branding',
			array(
				array(
					'methods'             => 'GET',
					'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
					'callback'            => array( __CLASS__, 'get_branding' ),
				),
				array(
					'methods'             => 'POST',
					'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
					'callback'            => array( __CLASS__, 'post_branding' ),
				),
			)
		);
		register_rest_route(
			'flexilay/v1',
			'/branding/upload',
			array(
				'methods'             => 'POST',
				'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
				'callback'            => array( __CLASS__, 'branding_upload' ),
			)
		);
		register_rest_route(
			'flexilay/v1',
			'/branding/reset',
			array(
				'methods'             => 'POST',
				'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
				'callback'            => array( __CLASS__, 'branding_reset' ),
			)
		);
		register_rest_route(
			'flexilay/v1',
			'/branding/refresh',
			array(
				'methods'             => 'POST',
				'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
				'callback'            => array( __CLASS__, 'branding_refresh' ),
			)
		);
		register_rest_route(
			'flexilay/v1',
			'/onboarding/register',
			array(
				'methods'             => 'POST',
				'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
				'callback'            => array( __CLASS__, 'onboarding_register' ),
			)
		);
		register_rest_route(
			'flexilay/v1',
			'/onboarding/pair',
			array(
				'methods'             => 'POST',
				'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
				'callback'            => array( __CLASS__, 'onboarding_pair' ),
			)
		);
		register_rest_route(
			'flexilay/v1',
			'/stripe/connect/start',
			array(
				'methods'             => 'GET',
				'permission_callback' => array( __CLASS__, 'perm_manage_woo' ),
				'callback'            => array( __CLASS__, 'stripe_connect_start' ),
			)
		);

		// --- Webhook endpoint (NO WordPress auth — verified by HMAC signature) ---
		register_rest_route(
			'flexilay/v1',
			'/webhooks/plan-status',
			array(
				'methods'             => 'POST',
				'permission_callback' => '__return_true', // Public — HMAC-verified below
				'callback'            => array( __CLASS__, 'webhook_plan_status' ),
			)
		);

		// --- Pairing origin proof (NO WordPress auth — returns only an HMAC, never the token) ---
		// Lets the FlexiLay backend confirm that a re-registration request truly
		// originates from this site (e.g. after a delete + reinstall minted a new
		// install token) by answering a nonce challenge with HMAC(nonce, token).
		register_rest_route(
			'flexilay/v1',
			'/verify-pairing',
			array(
				'methods'             => 'POST',
				'permission_callback' => '__return_true',
				'callback'            => array( __CLASS__, 'verify_pairing' ),
			)
		);
	}

	// -----------------------------------------------------------------------
	// PERMISSIONS
	// -----------------------------------------------------------------------
	public static function perm_manage_woo(): bool {
		return current_user_can( 'manage_woocommerce' );
	}

	// -----------------------------------------------------------------------
	// HELPERS
	// -----------------------------------------------------------------------
	private static function wp_error( string $code, string $message, int $status = 400 ) {
		return new WP_Error( $code, $message, array( 'status' => $status ) );
	}

	private static function log( string $message, array $context = array() ): void {
		if ( defined( 'WP_DEBUG_LOG' ) && WP_DEBUG_LOG ) {
			error_log( '[FlexiLay] ' . $message . ( $context ? ' | ' . wp_json_encode( $context ) : '' ) ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log -- guarded by WP_DEBUG_LOG for support diagnostics only
		}
	}

	private static function status_message_blob( array $out ): string {
		$parts = array();
		foreach ( array( 'error', 'message', 'msg', 'detail', 'details', 'raw' ) as $key ) {
			if ( isset( $out[ $key ] ) && $out[ $key ] !== '' && $out[ $key ] !== null ) {
				$parts[] = is_scalar( $out[ $key ] ) ? (string) $out[ $key ] : wp_json_encode( $out[ $key ] );
			}
		}
		return strtolower( implode( ' | ', $parts ) );
	}

	private static function status_indicates_missing_merchant( array $out ): bool {
		if ( isset( $out['_http'] ) && (int) $out['_http'] === 404 ) {
			return true;
		}
		$hay = self::status_message_blob( $out );
		return ( strpos( $hay, 'merchant not found' ) !== false );
	}

	/**
	 * Verify HMAC-SHA256 signature from FlexiLay backend webhooks.
	 * Signature = HMAC-SHA256(raw JSON body, installToken)
	 */
	private static function verify_webhook_signature( WP_REST_Request $req ): bool {
		$sig = $req->get_header( 'x_flexilay_signature' );
		if ( empty( $sig ) ) {
			return false;
		}

		$secret = trim( (string) Flexilay_Woo_Options::get_install_token() );
		if ( $secret === '' ) {
			$secret = trim( (string) Flexilay_Woo_Options::get_api_key() );
		}
		if ( $secret === '' ) {
			return false;
		}

		$body     = $req->get_body();
		$expected = hash_hmac( 'sha256', $body, $secret );

		return hash_equals( $expected, (string) $sig );
	}

	/**
	 * Rate-limit check using WordPress transients.
	 * Returns true if rate-limited (should block).
	 */
	private static function is_rate_limited( string $action, int $cooldown_seconds = 30 ): bool {
		$key = 'flexilay_rl_' . $action . '_' . get_current_user_id();
		if ( get_transient( $key ) ) {
			return true;
		}
		set_transient( $key, 1, $cooldown_seconds );
		return false;
	}

	// -----------------------------------------------------------------------
	// WEBHOOK: Plan Status Update (from FlexiLay backend)
	// Mirrors Shopify's order lifecycle: hold on active, release on completed, cancel on cancelled
	// -----------------------------------------------------------------------
	/**
	 * Answer a pairing-origin nonce challenge from the FlexiLay backend.
	 *
	 * Returns HMAC-SHA256(nonce, install_token) — never the token itself — so
	 * the backend can confirm this site holds a given install token (proving a
	 * re-registration request genuinely originates here) without the token ever
	 * crossing the wire. Safe to expose publicly.
	 */
	public static function verify_pairing( WP_REST_Request $req ) {
		$body  = $req->get_json_params();
		$nonce = is_array( $body ) && isset( $body['nonce'] ) ? (string) $body['nonce'] : '';
		$nonce = trim( $nonce );

		// Accept only the backend's challenge format: a random hex nonce (48 chars).
		if ( ! preg_match( '/^[a-f0-9]{32,128}\z/', $nonce ) ) {
			return rest_ensure_response(
				array(
					'ok'    => false,
					'error' => 'invalid_nonce',
				)
			);
		}

		$token = trim( (string) Flexilay_Woo_Options::get_install_token() );
		if ( $token === '' ) {
			return rest_ensure_response(
				array(
					'ok'    => false,
					'error' => 'no_token',
				)
			);
		}

		return rest_ensure_response(
			array(
				'ok'    => true,
				'proof' => hash_hmac( 'sha256', $nonce, $token ),
				'shop'  => Flexilay_Woo_Options::get_shop_domain(),
			)
		);
	}

	public static function webhook_plan_status( WP_REST_Request $req ) {
		// Verify HMAC signature
		if ( ! self::verify_webhook_signature( $req ) ) {
			self::log( 'webhook_plan_status: invalid signature' );
			return new WP_Error( 'invalid_signature', 'Invalid webhook signature', array( 'status' => 401 ) );
		}

		// Order status changes made below must not echo a cancel notification
		// back to the backend that sent this webhook.
		if ( class_exists( 'Flexilay_Woo_Order_Lifecycle' ) ) {
			Flexilay_Woo_Order_Lifecycle::$suppress_notify = true;
		}

		$body              = $req->get_json_params();
		$plan_id           = isset( $body['planId'] ) ? sanitize_text_field( (string) $body['planId'] ) : '';
		$external_order_id = isset( $body['externalOrderId'] ) ? sanitize_text_field( (string) $body['externalOrderId'] ) : '';
		$status            = isset( $body['status'] ) ? sanitize_text_field( (string) $body['status'] ) : '';

		if ( ! $status ) {
			return rest_ensure_response(
				array(
					'ok'    => false,
					'error' => 'Missing status',
				)
			);
		}

		self::log(
			'webhook_plan_status',
			array(
				'planId'  => $plan_id,
				'orderId' => $external_order_id,
				'status'  => $status,
			)
		);

		// Find the WooCommerce order
		$order = null;
		if ( $external_order_id && function_exists( 'wc_get_order' ) ) {
			$order = wc_get_order( absint( $external_order_id ) );
		}

		if ( ! $order ) {
			return rest_ensure_response(
				array(
					'ok'    => false,
					'error' => 'Order not found',
				)
			);
		}

		$status = strtolower( $status );

		// FlexiLay retries a delivery it could not confirm, so the same one can
		// arrive twice — apply each delivery once.
		$delivery_id = isset( $body['deliveryId'] ) ? sanitize_text_field( (string) $body['deliveryId'] ) : '';
		if ( $delivery_id !== '' ) {
			$seen = $order->get_meta( '_flexilay_deliveries' );
			$seen = is_array( $seen ) ? $seen : array();
			if ( in_array( $delivery_id, $seen, true ) ) {
				return rest_ensure_response(
					array(
						'ok'      => true,
						'status'  => $status,
						'skipped' => 'duplicate',
					)
				);
			}
			$seen[] = $delivery_id;
			$order->update_meta_data( '_flexilay_deliveries', array_slice( $seen, -20 ) );
		}

		// A retried status can land after a newer one — never let an older
		// status (e.g. "active") override a newer one (e.g. "completed").
		$occurred_at = isset( $body['occurredAt'] ) ? strtotime( (string) $body['occurredAt'] ) : false;
		if ( 'charge_refunded' !== $status && $occurred_at ) {
			$applied_at = (int) $order->get_meta( '_flexilay_status_at' );
			if ( $applied_at && $occurred_at < $applied_at ) {
				$order->save();
				return rest_ensure_response(
					array(
						'ok'      => true,
						'status'  => $status,
						'skipped' => 'stale',
					)
				);
			}
			$order->update_meta_data( '_flexilay_status_at', $occurred_at );
		}

		// Map FlexiLay plan status to WooCommerce order actions
		// Mirrors Shopify flow: hold → release → cancel
		switch ( $status ) {
			case 'scheduled':
			case 'active':
				// Never resurrect an order that reached a final state on the Woo
				// side (merchant cancel, unpaid auto-cancel, refund) — surface the
				// mismatch to the merchant instead of silently overriding it.
				if ( in_array( $order->get_status(), array( 'cancelled', 'refunded', 'failed' ), true ) ) {
					$order->update_meta_data( '_flexilay_plan_id', $plan_id );
					$order->add_order_note( sprintf( 'FlexiLay: plan %s is %s, but this order is %s — review needed (the order status was NOT changed).', $plan_id, $status, $order->get_status() ) );
					$order->save();
					return rest_ensure_response(
						array(
							'ok'      => true,
							'status'  => $status,
							'skipped' => 'order_final',
						)
					);
				}
				// Plan is active — put order on hold, add notes
				if ( ! in_array( $order->get_status(), array( 'on-hold' ), true ) ) {
					$order->update_status( 'on-hold', 'FlexiLay: Payment plan active — hold until fully paid.' );
				}
				// Add FlexiLay metadata
				$order->update_meta_data( '_flexilay_plan_id', $plan_id );
				$order->update_meta_data( '_flexilay_status', $status );
				$order->add_order_note( sprintf( 'FlexiLay plan %s is now %s.', $plan_id, $status ) );
				$order->save();
				break;

			case 'completed':
				// Plan fully paid — release hold, mark processing (ready to fulfil)
				$order->update_meta_data( '_flexilay_status', 'completed' );
				if ( in_array( $order->get_status(), array( 'cancelled', 'refunded', 'failed' ), true ) ) {
					$order->add_order_note( sprintf( 'FlexiLay: plan %s is fully paid, but this order is %s — review needed (the order status was NOT changed).', $plan_id, $order->get_status() ) );
					$order->save();
					return rest_ensure_response(
						array(
							'ok'      => true,
							'status'  => $status,
							'skipped' => 'order_final',
						)
					);
				}
				if ( in_array( $order->get_status(), array( 'on-hold', 'pending' ), true ) ) {
					$order->update_status( 'processing', 'FlexiLay: Plan fully paid — ready to fulfil.' );
				}
				$order->add_order_note( sprintf( 'FlexiLay plan %s is fully paid. Order ready to fulfil.', $plan_id ) );
				$order->save();
				break;

			case 'cancelled':
				// Plan cancelled — cancel WooCommerce order
				$order->update_meta_data( '_flexilay_status', 'cancelled' );
				if ( ! in_array( $order->get_status(), array( 'cancelled', 'refunded' ), true ) ) {
					$order->update_status( 'cancelled', 'FlexiLay: Payment plan was cancelled.' );
				}
				$order->add_order_note( sprintf( 'FlexiLay plan %s has been cancelled.', $plan_id ) );
				$order->save();
				break;

			case 'overdue':
				// Plan overdue — add warning note but keep on-hold
				$order->update_meta_data( '_flexilay_status', 'overdue' );
				$order->add_order_note( sprintf( 'FlexiLay plan %s has overdue payments. Customer has been notified.', $plan_id ) );
				$order->save();
				break;

			case 'refunded':
				// Plan refunded
				$order->update_meta_data( '_flexilay_status', 'refunded' );
				if ( ! in_array( $order->get_status(), array( 'refunded', 'cancelled' ), true ) ) {
					$order->update_status( 'refunded', 'FlexiLay: Payment plan was refunded.' );
				}
				$order->add_order_note( sprintf( 'FlexiLay plan %s has been refunded.', $plan_id ) );
				$order->save();
				break;

			case 'charge_refunded':
				// One payment was refunded to the customer. The plan carries on and
				// the amount is owed again, so the order total and status stay as
				// they are — record it for the merchant.
				$amount_cents = isset( $body['amountCents'] ) ? (int) $body['amountCents'] : 0;
				$currency     = isset( $body['currency'] ) ? strtoupper( sanitize_text_field( (string) $body['currency'] ) ) : $order->get_currency();
				$amount_text  = function_exists( 'wc_price' )
					? html_entity_decode( wp_strip_all_tags( wc_price( $amount_cents / 100, array( 'currency' => $currency ) ) ), ENT_QUOTES, 'UTF-8' )
					: number_format( $amount_cents / 100, 2 ) . ' ' . $currency;
				$order->add_order_note( sprintf( 'FlexiLay: %1$s was refunded to the customer for plan %2$s. That amount is owed again and stays on the plan\'s schedule — the order is unchanged.', $amount_text, $plan_id ) );
				$order->save();
				break;

			default:
				$order->add_order_note( sprintf( 'FlexiLay plan %s status changed to: %s', $plan_id, $status ) );
				$order->save();
				break;
		}

		return rest_ensure_response(
			array(
				'ok'     => true,
				'status' => $status,
			)
		);
	}

	// -----------------------------------------------------------------------
	// ADMIN ENDPOINTS (proxied to FlexiLay backend)
	// -----------------------------------------------------------------------

	public static function status( WP_REST_Request $req ) {
		$out = Flexilay_Woo_Node_Client::request( 'GET', '/api/merchant/status', array(), 'wp-admin' );

		if ( ! is_array( $out ) ) {
			$out = array(
				'ok'    => false,
				'error' => 'invalid_status_response',
			);
		}

		// Mirror the branding mode locally so the gateway can pick its checkout
		// lockup without an HTTP call while rendering. Refreshed on every admin
		// status poll; a store whose admin never opens FlexiLay keeps the default.
		if ( isset( $out['brandingMode'] ) && is_string( $out['brandingMode'] ) ) {
			Flexilay_Woo_Options::set_branding_mode( $out['brandingMode'] );
		}

		$local_api_key = trim( (string) Flexilay_Woo_Options::get_api_key() );
		$missing       = self::status_indicates_missing_merchant( $out );

		if ( $missing ) {
			if ( $local_api_key !== '' ) {
				Flexilay_Woo_Options::set( 'api_key', '' );
			}
			$out['merchantMissing']     = true;
			$out['hasApiKey']           = false;
			$out['apiKeyPresent']       = false;
			$out['paired']              = false;
			$out['registered']          = false;
			$out['stripeConnected']     = false;
			$out['onboardingComplete']  = false;
			$out['onboardingCompleted'] = false;
		} else {
			$out['merchantMissing'] = false;
			if ( $local_api_key !== '' ) {
				$out['localApiKeyPresent'] = true;
				if ( empty( $out['hasApiKey'] ) && empty( $out['apiKeyPresent'] ) ) {
					$out['hasApiKey'] = true;
				}
				if ( empty( $out['paired'] ) && empty( $out['registered'] ) ) {
					$out['paired'] = true;
				}
			} else {
				$out['localApiKeyPresent'] = false;
			}
		}

		// Gateway state sync: auto-enable once when onboarding completes, and
		// keep the backend informed of the current enabled state (no-ops when
		// unpaired or unchanged). Status is polled on every FlexiLay admin
		// page load, so a Stripe-connect return trips the auto-enable promptly.
		if ( ! $missing && class_exists( 'Flexilay_Woo_Gateway_State' ) ) {
			Flexilay_Woo_Gateway_State::maybe_auto_enable( $out );
			Flexilay_Woo_Gateway_State::report_current_state();
			$out['gatewayEnabled'] = Flexilay_Woo_Gateway_State::is_gateway_enabled();
		}

		return rest_ensure_response( $out );
	}

	public static function plans( WP_REST_Request $req ) {
		$limit = (int) $req->get_param( 'limit' );
		if ( $limit <= 0 ) {
			$limit = 200; }
		$out = Flexilay_Woo_Node_Client::request(
			'GET',
			'/api/merchant/plans',
			array(
				'query' => array( 'limit' => min( max( $limit, 1 ), 500 ) ),
			),
			'wp-admin'
		);
		return rest_ensure_response( $out );
	}

	/**
	 * Fetch a FlexiLay legal document server-side and return its HTML so the
	 * admin app can show it in a modal. Done via wp_remote_get (server-to-server)
	 * because the /legal/* pages send frame-ancestors that forbid embedding them
	 * in a cross-origin (merchant-domain) iframe.
	 */
	public static function get_legal( WP_REST_Request $req ) {
		$doc   = sanitize_key( (string) $req->get_param( 'doc' ) );
		$allow = array( 'merchant-terms', 'merchant-msa', 'privacy-policy' );
		if ( ! in_array( $doc, $allow, true ) ) {
			return self::wp_error( 'invalid_doc', 'Unknown document', 400 );
		}

		$api_base = Flexilay_Woo_Options::get_api_base();
		if ( $api_base === '' ) {
			return self::wp_error( 'missing_api_base', 'FlexiLay API base URL is not set', 400 );
		}

		$url  = rtrim( $api_base, '/' ) . '/legal/' . $doc;
		$resp = wp_remote_get( $url, array( 'timeout' => 20 ) );
		if ( is_wp_error( $resp ) ) {
			return self::wp_error( 'request_failed', $resp->get_error_message(), 502 );
		}

		$code = (int) wp_remote_retrieve_response_code( $resp );
		$body = (string) wp_remote_retrieve_body( $resp );
		if ( $code >= 400 || $body === '' ) {
			return self::wp_error( 'fetch_failed', 'Could not load document (HTTP ' . $code . ')', 502 );
		}

		return rest_ensure_response(
			array(
				'ok'   => true,
				'doc'  => $doc,
				'html' => $body,
				'url'  => $url,
			)
		);
	}

	public static function set_crisp( WP_REST_Request $req ) {
		$body    = $req->get_json_params();
		$enabled = ! empty( $body['enabled'] );
		if ( class_exists( 'Flexilay_Woo_Options' ) ) {
			Flexilay_Woo_Options::set_enable_crisp( (bool) $enabled );
		}
		return rest_ensure_response(
			array(
				'ok'      => true,
				'enabled' => (bool) $enabled,
			)
		);
	}

	public static function get_settings( WP_REST_Request $req ) {
		$status = Flexilay_Woo_Node_Client::request( 'GET', '/api/merchant/status', array(), 'wp-admin' );
		if ( is_array( $status ) && self::status_indicates_missing_merchant( $status ) ) {
			return rest_ensure_response(
				array(
					'ok'              => true,
					'settings'        => array( 'acceptedDocs' => array() ),
					'merchantMissing' => true,
				)
			);
		}
		$out = Flexilay_Woo_Node_Client::request( 'GET', '/api/merchant/settings', array(), 'wp-admin' );
		return rest_ensure_response( $out );
	}

	public static function post_settings( WP_REST_Request $req ) {
		$settings = $req->get_param( 'settings' );
		if ( ! is_array( $settings ) ) {
			return self::wp_error( 'invalid_settings', 'settings must be an object', 400 );
		}
		$out = Flexilay_Woo_Node_Client::request(
			'POST',
			'/api/merchant/settings',
			array(
				'body' => array( 'settings' => $settings ),
			),
			'wp-admin'
		);

		// Mirror the saved branding mode locally right away so the checkout lockup
		// switches on this save rather than on the next admin status poll. The
		// backend response carries the merged settings, so mirror what it accepted
		// (not what was sent).
		if ( ! empty( $out['ok'] ) && isset( $out['settings']['branding']['mode'] ) && is_string( $out['settings']['branding']['mode'] ) ) {
			Flexilay_Woo_Options::set_branding_mode( $out['settings']['branding']['mode'] );
		}

		return rest_ensure_response( $out );
	}

	/* ---------------- Checkout Look (branding) ---------------- */

	/**
	 * Image URLs in the branding panel are root-relative to the FlexiLay host
	 * (/proxy/merchant-assets/...). wp-admin lives on the store's own domain,
	 * so prefix them with the API base before the admin app renders them.
	 */
	private static function absolutise_branding_urls( array $out ): array {
		if ( empty( $out['branding'] ) || ! is_array( $out['branding'] ) ) {
			return $out;
		}
		$base = rtrim( Flexilay_Woo_Options::get_api_base(), '/' );
		foreach ( array( 'logo', 'square', 'hero' ) as $slot ) {
			if ( isset( $out['branding'][ $slot ]['url'] ) && is_string( $out['branding'][ $slot ]['url'] ) ) {
				$url = $out['branding'][ $slot ]['url'];
				if ( $url !== '' && $url[0] === '/' ) {
					$out['branding'][ $slot ]['url'] = $base . $url;
				}
			}
		}
		return $out;
	}

	/**
	 * Hand a branding response back to the admin app. A backend refusal
	 * (ok:false — bad hex, oversize upload, unsupported type…) becomes a REST
	 * error carrying the backend's message, so apiFetch rejects and the panel
	 * shows it verbatim instead of silently rendering nothing.
	 */
	private static function branding_response( $out ) {
		if ( ! is_array( $out ) ) {
			return self::wp_error( 'flexilay_branding', 'FlexiLay did not answer. Please try again.', 502 );
		}
		if ( empty( $out['ok'] ) ) {
			$http   = isset( $out['_http'] ) ? (int) $out['_http'] : 0;
			$status = ( $http >= 400 && $http < 600 ) ? $http : 502;
			$msg    = isset( $out['error'] ) && is_string( $out['error'] ) && $out['error'] !== ''
				? $out['error']
				: 'Could not update checkout branding right now.';
			// A signature FlexiLay refuses answers with a redirect to its login
			// page, which the HTTP client follows to HTML (non_json_response).
			if ( $status === 401 || $status === 403 || $msg === 'non_json_response' ) {
				$msg = 'FlexiLay rejected this request. Re-pair the plugin from the Onboarding tab, then try again.';
			}
			return self::wp_error( 'flexilay_branding', $msg, $status );
		}
		unset( $out['_http'] );
		return rest_ensure_response( self::absolutise_branding_urls( $out ) );
	}

	public static function get_branding( WP_REST_Request $req ) {
		$out = Flexilay_Woo_Node_Client::request( 'GET', '/api/merchant/branding', array(), 'wp-admin' );
		return self::branding_response( $out );
	}

	/** { enabled?: bool, brandColor?: "#rrggbb", sourceUrl?: "https://…" | "" } */
	public static function post_branding( WP_REST_Request $req ) {
		$body = $req->get_json_params();
		if ( ! is_array( $body ) ) {
			$body = array();
		}
		$payload = array();
		if ( array_key_exists( 'enabled', $body ) ) {
			$payload['enabled'] = (bool) $body['enabled'];
		}
		if ( isset( $body['brandColor'] ) && is_string( $body['brandColor'] ) ) {
			$payload['brandColor'] = sanitize_text_field( $body['brandColor'] );
		}
		if ( array_key_exists( 'sourceUrl', $body ) && is_string( $body['sourceUrl'] ) ) {
			$payload['sourceUrl'] = esc_url_raw( trim( $body['sourceUrl'] ) );
		}
		if ( empty( $payload ) ) {
			return self::wp_error( 'invalid_branding', 'Nothing to update.', 400 );
		}
		$out = Flexilay_Woo_Node_Client::request( 'POST', '/api/merchant/branding', array( 'body' => $payload ), 'wp-admin' );
		return self::branding_response( $out );
	}

	/**
	 * { slot: "logo"|"square"|"hero", dataUrl: "data:image/…;base64,…" }
	 * The image travels as a data: URL inside JSON (the backend has no
	 * multipart parser); the admin app caps files at 5 MB before encoding.
	 */
	public static function branding_upload( WP_REST_Request $req ) {
		$body = $req->get_json_params();
		$slot = is_array( $body ) && isset( $body['slot'] ) ? sanitize_key( (string) $body['slot'] ) : '';
		$data = is_array( $body ) && isset( $body['dataUrl'] ) && is_string( $body['dataUrl'] ) ? $body['dataUrl'] : '';
		if ( ! in_array( $slot, array( 'logo', 'square', 'hero' ), true ) ) {
			return self::wp_error( 'invalid_slot', 'Unknown image slot.', 400 );
		}
		if ( strpos( $data, 'data:image/' ) !== 0 ) {
			return self::wp_error( 'invalid_image', 'Please choose a PNG, JPEG, WebP or SVG image.', 400 );
		}
		$out = Flexilay_Woo_Node_Client::request(
			'POST',
			'/api/merchant/branding/upload',
			array(
				'body'    => array(
					'slot'    => $slot,
					'dataUrl' => $data,
				),
				'timeout' => 60,
			),
			'wp-admin'
		);
		return self::branding_response( $out );
	}

	/** { what: "logo"|"square"|"hero"|"brandColor" } — drop the merchant's override, back to what was detected. */
	public static function branding_reset( WP_REST_Request $req ) {
		$body = $req->get_json_params();
		$what = is_array( $body ) && isset( $body['what'] ) ? sanitize_text_field( (string) $body['what'] ) : '';
		if ( ! in_array( $what, array( 'logo', 'square', 'hero', 'brandColor' ), true ) ) {
			return self::wp_error( 'invalid_reset', 'Unknown branding key.', 400 );
		}
		$out = Flexilay_Woo_Node_Client::request( 'POST', '/api/merchant/branding/reset', array( 'body' => array( 'what' => $what ) ), 'wp-admin' );
		return self::branding_response( $out );
	}

	/** Re-read logo / photo / colour from the store's website. The backend may render the page in a headless browser, so allow well over its ~45 s worst case. */
	public static function branding_refresh( WP_REST_Request $req ) {
		$out = Flexilay_Woo_Node_Client::request(
			'POST',
			'/api/merchant/branding/refresh',
			array(
				'body'    => array(),
				'timeout' => 90,
			),
			'wp-admin'
		);
		return self::branding_response( $out );
	}

	public static function onboarding_register( WP_REST_Request $req ) {
		// Rate limiting. Registration is auto-triggered on page load, so keep the
		// cooldown short enough that a manual reload isn't blocked for long.
		if ( self::is_rate_limited( 'register', 10 ) ) {
			return self::wp_error( 'rate_limited', 'Please wait before trying again.', 429 );
		}

		$api_base = Flexilay_Woo_Options::get_api_base();
		if ( $api_base === '' ) {
			return self::wp_error( 'missing_api_base', 'FlexiLay API base URL is not set', 400 );
		}

		$shop = Flexilay_Woo_Options::get_shop_domain();
		$tok  = Flexilay_Woo_Options::ensure_install_token();

		$body = array(
			'businessName'  => get_bloginfo( 'name' ),
			'contactEmail'  => get_option( 'admin_email' ),
			'contactName'   => wp_get_current_user() ? wp_get_current_user()->display_name : '',
			'platform'      => 'woocommerce',
			'siteUrl'       => home_url(),
			// Where FlexiLay sends plan updates: our own REST URL, right for plain
			// permalinks and sub-directory installs (1.4.7).
			'webhookUrl'    => rest_url( 'flexilay/v1/webhooks/plan-status' ),
			'pluginVersion' => defined( 'FLEXILAY_WOO_PLUGIN_VERSION' ) ? FLEXILAY_WOO_PLUGIN_VERSION : '',
			'wcVersion'     => defined( 'WC_VERSION' ) ? WC_VERSION : '',
		);

		$url  = $api_base . '/api/connectors/woocommerce/register';
		$resp = wp_remote_post(
			$url,
			array(
				'timeout' => 25,
				'headers' => array(
					'Content-Type'             => 'application/json',
					'X-Flexilay-Shop'          => $shop,
					'X-Flexilay-Install-Token' => $tok,
				),
				'body'    => wp_json_encode( $body ),
			)
		);

		if ( is_wp_error( $resp ) ) {
			self::log( 'onboarding_register failed', array( 'error' => $resp->get_error_message() ) );
			return self::wp_error( 'request_failed', $resp->get_error_message(), 500 );
		}

		$code = (int) wp_remote_retrieve_response_code( $resp );
		$raw  = (string) wp_remote_retrieve_body( $resp );
		$data = json_decode( $raw, true );

		if ( json_last_error() !== JSON_ERROR_NONE ) {
			self::log( 'onboarding_register: non-JSON response', array( 'http' => $code ) );
			return self::wp_error( 'non_json', 'Non-JSON response from FlexiLay', 502 );
		}

		if ( $code >= 400 ) {
			self::log(
				'onboarding_register: HTTP error',
				array(
					'http'  => $code,
					'error' => $data['error'] ?? '',
				)
			);
		}

		if ( ! empty( $data['ok'] ) ) {
			Flexilay_Woo_Options::set( 'api_key', '' );
			self::log( 'onboarding_register: success' );
		}

		return rest_ensure_response( $data );
	}

	public static function plan_manual_create( WP_REST_Request $req ) {
		$body = $req->get_json_params();
		if ( ! is_array( $body ) ) {
			$body = array(); }

		$body['shopDomain'] = Flexilay_Woo_Options::get_shop_domain();

		$out = Flexilay_Woo_Node_Client::request(
			'POST',
			'/api/plans/draft',
			array(
				'body' => $body,
			),
			'wp-admin'
		);

		return rest_ensure_response( $out );
	}

	public static function onboarding_complete( WP_REST_Request $req ) {
		$api_base = Flexilay_Woo_Options::get_api_base();
		if ( $api_base === '' ) {
			return self::wp_error( 'missing_api_base', 'FlexiLay API base URL is not set', 400 );
		}

		$body     = $req->get_json_params();
		$accepted = isset( $body['acceptedDocs'] ) ? $body['acceptedDocs'] : null;

		if ( ! is_array( $accepted ) ) {
			return self::wp_error( 'invalid_accepted_docs', 'acceptedDocs must be an array', 400 );
		}

		$return_to = admin_url( 'admin.php?page=flexilay-onboarding' );
		$signed    = Flexilay_Woo_Node_Client::sign_query( $return_to );
		if ( is_wp_error( $signed ) ) {
			return $signed;
		}
		$url = add_query_arg( $signed, $api_base . '/app/onboarding/complete' );

		$resp = wp_remote_post(
			$url,
			array(
				'timeout' => 25,
				'headers' => array(
					'Content-Type'    => 'application/x-www-form-urlencoded; charset=UTF-8',
					'X-Flexilay-Shop' => Flexilay_Woo_Options::get_shop_domain(),
				),
				'body'    => array(
					'acceptedDocs' => wp_json_encode( array_values( $accepted ) ),
				),
			)
		);

		if ( is_wp_error( $resp ) ) {
			return self::wp_error( 'request_failed', $resp->get_error_message(), 500 );
		}

		$raw  = (string) wp_remote_retrieve_body( $resp );
		$data = json_decode( $raw, true );

		if ( json_last_error() === JSON_ERROR_NONE && is_array( $data ) ) {
			self::log( 'onboarding_complete: success' );
			return rest_ensure_response( $data );
		}

		$code = (int) wp_remote_retrieve_response_code( $resp );
		return rest_ensure_response(
			array(
				'ok'   => ( $code >= 200 && $code < 400 ),
				'http' => $code,
			)
		);
	}

	public static function onboarding_pair( WP_REST_Request $req ) {
		// Rate limiting. Pairing is the lightweight "check approval" call that the
		// UI polls and the merchant clicks, so keep the cooldown short.
		if ( self::is_rate_limited( 'pair', 5 ) ) {
			return self::wp_error( 'rate_limited', 'Please wait before trying again.', 429 );
		}

		$api_base = Flexilay_Woo_Options::get_api_base();
		if ( $api_base === '' ) {
			return self::wp_error( 'missing_api_base', 'FlexiLay API base URL is not set', 400 );
		}

		$shop = Flexilay_Woo_Options::get_shop_domain();
		$tok  = Flexilay_Woo_Options::ensure_install_token();

		$url  = $api_base . '/api/connectors/woocommerce/pair';
		$resp = wp_remote_post(
			$url,
			array(
				'timeout' => 25,
				'headers' => array(
					'Content-Type'             => 'application/json',
					'X-Flexilay-Shop'          => $shop,
					'X-Flexilay-Install-Token' => $tok,
				),
				'body'    => wp_json_encode( array( 'ok' => true ) ),
			)
		);

		if ( is_wp_error( $resp ) ) {
			self::log( 'onboarding_pair failed', array( 'error' => $resp->get_error_message() ) );
			return self::wp_error( 'request_failed', $resp->get_error_message(), 500 );
		}

		$code = (int) wp_remote_retrieve_response_code( $resp );
		$raw  = (string) wp_remote_retrieve_body( $resp );
		$data = json_decode( $raw, true );

		if ( json_last_error() !== JSON_ERROR_NONE ) {
			return self::wp_error( 'non_json', 'Non-JSON response from FlexiLay', 502 );
		}

		if ( $code >= 400 ) {
			self::log( 'onboarding_pair: HTTP error', array( 'http' => $code ) );
		}

		// Persist apiKey if returned
		$api_key = '';
		if ( ! empty( $data['apiKey'] ) && is_string( $data['apiKey'] ) ) {
			$api_key = (string) $data['apiKey'];
		} elseif ( ! empty( $data['data']['apiKey'] ) && is_string( $data['data']['apiKey'] ) ) {
			$api_key = (string) $data['data']['apiKey'];
		} elseif ( ! empty( $data['merchant']['apiKey'] ) && is_string( $data['merchant']['apiKey'] ) ) {
			$api_key = (string) $data['merchant']['apiKey'];
		}
		if ( $api_key !== '' ) {
			Flexilay_Woo_Options::set( 'api_key', sanitize_text_field( $api_key ) );
			$data['apiKey'] = $api_key;
			self::log( 'onboarding_pair: API key received and stored' );
		} else {
			Flexilay_Woo_Options::set( 'api_key', '' );
		}

		return rest_ensure_response( $data );
	}

	public static function stripe_connect_start( WP_REST_Request $req ) {
		$api_base = Flexilay_Woo_Options::get_api_base();
		if ( $api_base === '' ) {
			return self::wp_error( 'missing_api_base', 'FlexiLay API base URL is not set', 400 );
		}

		$return_to = admin_url( 'admin.php?page=flexilay-onboarding' );
		$signed    = Flexilay_Woo_Node_Client::sign_query( $return_to );
		$url       = add_query_arg( $signed, $api_base . '/api/stripe/connect/start' );

		$resp = wp_remote_get(
			$url,
			array(
				'timeout'     => 25,
				'redirection' => 0,
				'headers'     => array(
					'X-Flexilay-Shop' => Flexilay_Woo_Options::get_shop_domain(),
				),
			)
		);

		if ( is_wp_error( $resp ) ) {
			self::log( 'stripe_connect_start failed', array( 'error' => $resp->get_error_message() ) );
			return self::wp_error( 'request_failed', $resp->get_error_message(), 500 );
		}

		$code = (int) wp_remote_retrieve_response_code( $resp );
		$loc  = wp_remote_retrieve_header( $resp, 'location' );

		if ( is_array( $loc ) ) {
			$loc = reset( $loc );
		}

		// Handle redirect response (Location header)
		if ( $code >= 300 && $code < 400 && ! empty( $loc ) ) {
			$loc = (string) $loc;
			if ( strpos( $loc, 'http://' ) !== 0 && strpos( $loc, 'https://' ) !== 0 ) {
				$loc = rtrim( $api_base, '/' ) . '/' . ltrim( $loc, '/' );
			}
			return rest_ensure_response(
				array(
					'ok'   => true,
					'url'  => $loc,
					'http' => $code,
				)
			);
		}

		$raw  = (string) wp_remote_retrieve_body( $resp );
		$data = json_decode( $raw, true );

		// Handle JSON response
		if ( json_last_error() === JSON_ERROR_NONE && is_array( $data ) ) {
			if ( ! empty( $data['url'] ) ) {
				return rest_ensure_response(
					array(
						'ok'   => true,
						'url'  => (string) $data['url'],
						'http' => $code,
					)
				);
			}
			if ( ! empty( $data['redirectUrl'] ) ) {
				return rest_ensure_response(
					array(
						'ok'   => true,
						'url'  => (string) $data['redirectUrl'],
						'http' => $code,
					)
				);
			}
			return rest_ensure_response(
				array(
					'ok'    => false,
					'error' => $data['error'] ?? 'stripe_connect_failed',
					'http'  => $code,
				)
			);
		}

		// Handle HTML response — extract Stripe URL with strict validation
		if ( $code >= 200 && $code < 300 && is_string( $raw ) && $raw !== '' ) {
			if ( preg_match( '#(https://connect\.stripe\.com/oauth/authorize\?[^"\s<\']+)#i', $raw, $m ) ) {
				$u = (string) $m[1];
				$u = str_replace( array( "\\u0026", '&amp;' ), '&', $u );
				$u = str_replace( array( '\\/' ), '/', $u );
				// Validate extracted URL starts with Stripe domain
				if ( strpos( $u, 'https://connect.stripe.com/' ) === 0 ) {
					return rest_ensure_response(
						array(
							'ok'   => true,
							'url'  => $u,
							'http' => $code,
							'mode' => 'html_scan',
						)
					);
				}
			}
		}

		return rest_ensure_response(
			array(
				'ok'    => false,
				'error' => 'unexpected_response',
				'http'  => $code,
			)
		);
	}

	// -----------------------------------------------------------------------
	// PLAN ACTIONS (proxied to FlexiLay backend)
	// -----------------------------------------------------------------------

	public static function plan_cancel( WP_REST_Request $req ) {
		$id  = sanitize_text_field( (string) $req['id'] );
		$out = Flexilay_Woo_Node_Client::request(
			'POST',
			'/api/plans/' . rawurlencode( $id ) . '/cancel',
			array(
				'body' => array(),
			),
			'wp-admin'
		);
		self::log(
			'plan_cancel',
			array(
				'planId' => $id,
				'ok'     => ! empty( $out['ok'] ),
			)
		);
		return rest_ensure_response( $out );
	}

	public static function plan_delete_pending( WP_REST_Request $req ) {
		$id  = sanitize_text_field( (string) $req['id'] );
		$out = Flexilay_Woo_Node_Client::request(
			'POST',
			'/api/plans/' . rawurlencode( $id ) . '/delete-pending',
			array(
				'body' => array(),
			),
			'wp-admin'
		);
		self::log(
			'plan_delete_pending',
			array(
				'planId' => $id,
				'ok'     => ! empty( $out['ok'] ),
			)
		);
		return rest_ensure_response( $out );
	}

	public static function plan_refund_charge( WP_REST_Request $req ) {
		$id        = sanitize_text_field( (string) $req['id'] );
		$body      = $req->get_json_params();
		$charge_id = isset( $body['chargeId'] ) ? sanitize_text_field( (string) $body['chargeId'] ) : '';
		$out       = Flexilay_Woo_Node_Client::request(
			'POST',
			'/api/plans/' . rawurlencode( $id ) . '/refund',
			array(
				'body' => array( 'chargeId' => $charge_id ),
			),
			'wp-admin'
		);
		self::log(
			'plan_refund_charge',
			array(
				'planId'   => $id,
				'chargeId' => $charge_id,
				'ok'       => ! empty( $out['ok'] ),
			)
		);
		return rest_ensure_response( $out );
	}
}
