// adds the user's MFA methods and unverified identities, so the app can prompt the user to add them
function populate(jwt, user, registration, context) {
  var methods = (user.twoFactor && user.twoFactor.methods) || [];
  jwt.mfa_methods = methods.map(function (method) {
    return method.method;
  });

  // verified is true once the user proves control, or an admin marks the identity verified
  jwt.unverified_identities = (user.identities || [])
    .filter(function (identity) {
      var verifiable = identity.type === 'email' || identity.type === 'phoneNumber';
      // skip identities that an IdP or a Connector already vouched for
      return verifiable && !identity.verified && identity.verifiedReason !== 'Trusted';
    })
    .map(function (identity) {
      return identity.type;
    });
}
