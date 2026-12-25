const Stripe = require("stripe");

function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("STRIPE_SECRET_KEY not set");
  return Stripe(process.env.STRIPE_SECRET_KEY);
}

const CLIENT_URL = process.env.CLIENT_URL || "https://tallyon.io";

// Encode/decode subscription ID as the license key
function encodeKey(subscriptionId) {
  return Buffer.from(subscriptionId).toString("base64url");
}
function decodeKey(key) {
  try { return Buffer.from(key, "base64url").toString(); } catch { return null; }
}

// POST /api/pro/checkout — creates Stripe Checkout session, returns { url }
async function handleCheckout(req, res) {
  try {
    const stripe = getStripe();
    const priceId = process.env.STRIPE_PRICE_ID;
    if (!priceId) return res.status(500).json({ error: "STRIPE_PRICE_ID not set" });

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${CLIENT_URL}/?pro_session={CHECKOUT_SESSION_ID}`,
      cancel_url: `${CLIENT_URL}/?pro_cancelled=1`,
      allow_promotion_codes: true,
    });

    res.json({ url: session.url });
  } catch (err) {
    console.error("[pro] checkout error:", err.message);
    res.status(500).json({ error: "Failed to create checkout session" });
  }
}

// POST /api/pro/session — exchange Stripe session ID for a license key
async function handleSession(req, res) {
  try {
    const { session_id } = req.body ?? {};
    if (!session_id) return res.status(400).json({ error: "Missing session_id" });

    const stripe = getStripe();
    const session = await stripe.checkout.sessions.retrieve(session_id, {
      expand: ["subscription"],
    });

    if (session.payment_status !== "paid" && session.status !== "complete") {
      return res.status(402).json({ error: "Payment not complete" });
    }

    const subscriptionId = typeof session.subscription === "string"
      ? session.subscription
      : session.subscription?.id;

    if (!subscriptionId) return res.status(500).json({ error: "No subscription found" });

    const key = encodeKey(subscriptionId);
    res.json({ key });
  } catch (err) {
    console.error("[pro] session error:", err.message);
    res.status(500).json({ error: "Failed to retrieve session" });
  }
}

// POST /api/pro/verify — check if a license key is still active
async function handleVerify(req, res) {
  try {
    const { key } = req.body ?? {};
    if (!key) return res.json({ pro: false });

    const subscriptionId = decodeKey(key);
    if (!subscriptionId || !subscriptionId.startsWith("sub_")) {
      return res.json({ pro: false });
    }

    const stripe = getStripe();
    const sub = await stripe.subscriptions.retrieve(subscriptionId);
    const pro = sub.status === "active" || sub.status === "trialing";
    const until = pro ? new Date(sub.current_period_end * 1000).toISOString() : null;

    res.json({ pro, until });
  } catch (err) {
    // Subscription not found on Stripe → definitely not pro (deleted/invalid)
    if (err?.statusCode === 404 || err?.code === "resource_missing") {
      return res.json({ pro: false });
    }
    // Any other error (network, Stripe outage) → give benefit of the doubt
    // so a Stripe hiccup doesn't lock out paying subscribers
    res.json({ pro: true });
  }
}

// POST /api/pro/webhook — Stripe webhook (must use raw body)
async function handleWebhook(req, res) {
  const sig = req.headers["stripe-signature"];
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return res.status(500).send("Webhook secret not set");

  let event;
  try {
    event = Stripe(process.env.STRIPE_SECRET_KEY).webhooks.constructEvent(req.body, sig, secret);
  } catch (err) {
    console.error("[pro] webhook signature failed:", err.message);
    return res.status(400).send("Webhook signature verification failed");
  }

  // Log meaningful events — extend here for cancellation emails, etc.
  if (["customer.subscription.created", "customer.subscription.deleted", "customer.subscription.updated"].includes(event.type)) {
    const sub = event.data.object;
    console.log(`[pro] subscription ${event.type}: ${sub.id} status=${sub.status}`);
  }

  res.json({ received: true });
}

module.exports = { handleCheckout, handleSession, handleVerify, handleWebhook };
