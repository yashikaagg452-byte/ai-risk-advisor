import Time "mo:core/Time";
import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Text "mo:core/Text";
import Iter "mo:core/Iter";
import Order "mo:core/Order";
import Array "mo:core/Array";
import Runtime "mo:core/Runtime";
import Principal "mo:core/Principal";
import OutCall "http-outcalls/outcall";
import Stripe "stripe/stripe";
import AccessControl "authorization/access-control";
import MixinAuthorization "authorization/MixinAuthorization";

actor {
  // Initialize the access control system
  let accessControlState = AccessControl.initState();
  include MixinAuthorization(accessControlState);

  type UserProfile = {
    userId : Text;
    isPremium : Bool;
    createdAt : Int;
  };

  type ChatMessage = {
    id : Nat;
    userId : Text;
    role : Text;
    content : Text;
    timestamp : Int;
  };

  module ChatMessage {
    public func compare(message1 : ChatMessage, message2 : ChatMessage) : Order.Order {
      Nat.compare(message1.id, message2.id);
    };
  };

  type Role = {
    #user;
    #assistant;
  };

  func roleToText(role : Role) : Text {
    switch (role) {
      case (#user) { "user" };
      case (#assistant) { "assistant" };
    };
  };

  var stripeConfiguration : ?Stripe.StripeConfiguration = null;

  // Stripe configuration management
  public query ({ caller }) func isStripeConfigured() : async Bool {
    stripeConfiguration != null;
  };

  public shared ({ caller }) func setStripeConfiguration(config : Stripe.StripeConfiguration) : async () {
    if (not (AccessControl.hasPermission(accessControlState, caller, #admin))) {
      Runtime.trap("Unauthorized: Only admins can configure Stripe");
    };
    stripeConfiguration := ?config;
  };

  func getStripeConfiguration() : Stripe.StripeConfiguration {
    switch (stripeConfiguration) {
      case (null) { Runtime.trap("Stripe needs to be first configured") };
      case (?value) { value };
    };
  };

  // Stripe session management
  public query ({ caller }) func transform(input : OutCall.TransformationInput) : async OutCall.TransformationOutput {
    OutCall.transform(input);
  };

  public func getStripeSessionStatus(sessionId : Text) : async Stripe.StripeSessionStatus {
    await Stripe.getSessionStatus(getStripeConfiguration(), sessionId, transform);
  };

  public shared ({ caller }) func createCheckoutSession(items : [Stripe.ShoppingItem], successUrl : Text, cancelUrl : Text) : async Text {
    await Stripe.createCheckoutSession(getStripeConfiguration(), caller, items, successUrl, cancelUrl, transform);
  };

  let userProfiles = Map.empty<Text, UserProfile>();
  let chatMessages = Map.empty<Text, Map.Map<Nat, ChatMessage>>();
  var nextMessageId = 0;

  func getNextMessageId() : Nat {
    nextMessageId += 1;
    nextMessageId;
  };

  // Convert Principal to Text for userId mapping
  func principalToUserId(p : Principal) : Text {
    p.toText();
  };

  // Required: Get caller's own profile
  public query ({ caller }) func getCallerUserProfile() : async ?UserProfile {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Runtime.trap("Unauthorized: Only users can view profiles");
    };
    let userId = principalToUserId(caller);
    userProfiles.get(userId);
  };

  // Required: Save caller's own profile
  public shared ({ caller }) func saveCallerUserProfile(profile : UserProfile) : async () {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Runtime.trap("Unauthorized: Only users can save profiles");
    };
    let userId = principalToUserId(caller);
    let updatedProfile = {
      userId = userId;
      isPremium = profile.isPremium;
      createdAt = profile.createdAt;
    };
    userProfiles.add(userId, updatedProfile);
  };

  // Required: Get any user's profile (own or admin)
  public query ({ caller }) func getUserProfile(userId : Text) : async ?UserProfile {
    let callerUserId = principalToUserId(caller);
    if (userId != callerUserId and not AccessControl.isAdmin(accessControlState, caller)) {
      Runtime.trap("Unauthorized: Can only view your own profile");
    };
    userProfiles.get(userId);
  };

  // Create or update user - authenticated users only, can only create/update themselves
  public shared ({ caller }) func createOrUpdateUser(userId : Text) : async () {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Runtime.trap("Unauthorized: Only users can create profiles");
    };
    let callerUserId = principalToUserId(caller);
    if (userId != callerUserId and not AccessControl.isAdmin(accessControlState, caller)) {
      Runtime.trap("Unauthorized: Can only create/update your own profile");
    };
    let profile : UserProfile = {
      userId;
      isPremium = false;
      createdAt = Time.now();
    };
    userProfiles.add(userId, profile);
  };

  // Set user premium - admin only
  public shared ({ caller }) func setUserPremium(userId : Text) : async () {
    if (not (AccessControl.isAdmin(accessControlState, caller))) {
      Runtime.trap("Unauthorized: Only admins can set premium status");
    };
    switch (userProfiles.get(userId)) {
      case (null) { Runtime.trap("User not found") };
      case (?profile) {
        let updatedProfile = {
          userId = profile.userId;
          isPremium = true;
          createdAt = profile.createdAt;
        };
        userProfiles.add(userId, updatedProfile);
      };
    };
  };

  // Save chat message - users can only save to their own history
  public shared ({ caller }) func saveChatMessage(userId : Text, role : Text, content : Text) : async Nat {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Runtime.trap("Unauthorized: Only users can save messages");
    };
    let callerUserId = principalToUserId(caller);
    if (userId != callerUserId) {
      Runtime.trap("Unauthorized: Can only save messages to your own history");
    };
    let id = getNextMessageId();
    let message : ChatMessage = {
      id;
      userId;
      role;
      content;
      timestamp = Time.now();
    };
    let userMessages = switch (chatMessages.get(userId)) {
      case (null) { Map.empty<Nat, ChatMessage>() };
      case (?messages) { messages };
    };
    userMessages.add(id, message);
    chatMessages.add(userId, userMessages);
    id;
  };

  // Get chat history - users can only view their own history
  public query ({ caller }) func getChatHistory(userId : Text) : async [ChatMessage] {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Runtime.trap("Unauthorized: Only users can view chat history");
    };
    let callerUserId = principalToUserId(caller);
    if (userId != callerUserId) {
      Runtime.trap("Unauthorized: Can only view your own chat history");
    };
    switch (chatMessages.get(userId)) {
      case (null) { [] };
      case (?messages) { messages.values().toArray().sort() };
    };
  };

  // Clear chat history - users can only clear their own history
  public shared ({ caller }) func clearChatHistory(userId : Text) : async () {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Runtime.trap("Unauthorized: Only users can clear chat history");
    };
    let callerUserId = principalToUserId(caller);
    if (userId != callerUserId) {
      Runtime.trap("Unauthorized: Can only clear your own chat history");
    };
    chatMessages.remove(userId);
  };

  // Transform function for HTTP outcalls
  public query ({ caller }) func openAITransform(input : OutCall.TransformationInput) : async OutCall.TransformationOutput {
    OutCall.transform(input);
  };

  // Ask OpenAI - authenticated users only
  public shared ({ caller }) func askOpenAI(apiKey : Text, messagesJson : Text) : async Text {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Runtime.trap("Unauthorized: Only users can make API requests");
    };
    let url = "https://api.openai.com/v1/chat/completions";
    let body = "{ \"model\": \"gpt-4o\", \"messages\": " # messagesJson # " }";
    let headers = [
      {
        name = "Content-Type";
        value = "application/json";
      },
      {
        name = "Authorization";
        value = "Bearer " # apiKey;
      },
    ];
    await OutCall.httpPostRequest(url, headers, body, openAITransform);
  };

  // Handle Stripe webhook - admin only
  public shared ({ caller }) func handleStripeWebhook(payload : Text, userId : Text) : async Bool {
    if (not (AccessControl.isAdmin(accessControlState, caller))) {
      Runtime.trap("Unauthorized: Only admins can handle webhooks");
    };
    await setUserPremium(userId);
    true;
  };

  // Search messages - users can only search their own messages
  public query ({ caller }) func searchMessages(userId : Text, searchText : Text) : async [ChatMessage] {
    if (not (AccessControl.hasPermission(accessControlState, caller, #user))) {
      Runtime.trap("Unauthorized: Only users can search messages");
    };
    let callerUserId = principalToUserId(caller);
    if (userId != callerUserId) {
      Runtime.trap("Unauthorized: Can only search your own messages");
    };
    switch (chatMessages.get(userId)) {
      case (null) { [] };
      case (?messages) {
        messages.filter(func(_id, msg) { msg.content.contains(#text searchText) }).values().toArray();
      };
    };
  };
};
