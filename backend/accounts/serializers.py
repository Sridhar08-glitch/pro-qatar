from __future__ import annotations

from rest_framework import serializers

from .models import Invitation, Membership, User, UserSession
from .rbac import CLIENT_ROLES


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(help_text="e-mail or phone")
    password = serializers.CharField(write_only=True, trim_whitespace=False)


class OtpRequestSerializer(serializers.Serializer):
    identifier = serializers.CharField()
    channel = serializers.ChoiceField(choices=["email", "sms", "whatsapp"], default="email")


class LoginVerifySerializer(serializers.Serializer):
    challenge = serializers.CharField()
    code = serializers.CharField()
    method = serializers.ChoiceField(choices=["otp", "totp"], default="otp")


class RegisterCompanySerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=160)
    full_name_ar = serializers.CharField(max_length=160, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=24, required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, min_length=8, trim_whitespace=False)
    language = serializers.ChoiceField(choices=["en", "ar"], default="en")
    company_name = serializers.CharField(max_length=200)
    company_name_ar = serializers.CharField(max_length=200, required=False, allow_blank=True)
    cr_no = serializers.CharField(max_length=40, required=False, allow_blank=True)
    city = serializers.CharField(max_length=60, required=False, allow_blank=True)
    partner_code = serializers.CharField(max_length=40, required=False, allow_blank=True)

    def validate(self, attrs):
        if not attrs.get("email") and not attrs.get("phone"):
            raise serializers.ValidationError({"email": ["Provide an e-mail or a phone number."]})
        return attrs


class RegisterIndividualSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=160)
    full_name_ar = serializers.CharField(max_length=160, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=24, required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, min_length=8, trim_whitespace=False)
    language = serializers.ChoiceField(choices=["en", "ar"], default="en")
    qid_number = serializers.CharField(max_length=20, required=False, allow_blank=True)
    nationality = serializers.CharField(max_length=60, required=False, allow_blank=True)
    city = serializers.CharField(max_length=60, required=False, allow_blank=True)
    partner_code = serializers.CharField(max_length=40, required=False, allow_blank=True)

    def validate(self, attrs):
        if not attrs.get("email") and not attrs.get("phone"):
            raise serializers.ValidationError({"phone": ["Provide a phone number or an e-mail."]})
        return attrs


class PasswordChangeSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)


class ForgotSerializer(serializers.Serializer):
    identifier = serializers.CharField()


class ResetSerializer(serializers.Serializer):
    challenge = serializers.CharField()
    code = serializers.CharField()
    new_password = serializers.CharField(min_length=8)


class CodeSerializer(serializers.Serializer):
    challenge = serializers.CharField()
    code = serializers.CharField()


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "email", "phone", "full_name", "full_name_ar", "language", "kind", "staff_role", "initials", "avatar_hue",
                  "title_en", "title_ar", "email_verified", "phone_verified", "login_otp_enabled", "login_otp_channel", "totp_enabled"]
        read_only_fields = ["id", "kind", "staff_role", "email_verified", "phone_verified", "totp_enabled"]

    email_verified = serializers.SerializerMethodField()
    phone_verified = serializers.SerializerMethodField()

    def get_email_verified(self, obj) -> bool:
        return obj.email_verified_at is not None

    def get_phone_verified(self, obj) -> bool:
        return obj.phone_verified_at is not None


class UserUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["full_name", "full_name_ar", "language", "login_otp_enabled", "login_otp_channel"]


class SessionSerializer(serializers.ModelSerializer):
    id = serializers.CharField(source="sid")
    current = serializers.SerializerMethodField()

    class Meta:
        model = UserSession
        fields = ["id", "user_agent", "ip", "created_at", "last_seen_at", "revoked_at", "current"]

    def get_current(self, obj) -> bool:
        return obj.sid == self.context.get("current_sid")


class MemberSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = Membership
        fields = ["id", "user", "role", "is_active", "employee", "created_at"]
        read_only_fields = ["id", "user", "employee", "created_at"]


class MemberUpdateSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=CLIENT_ROLES, required=False)
    is_active = serializers.BooleanField(required=False)


class InvitationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Invitation
        fields = ["id", "email", "role", "expires_at", "accepted_at", "revoked_at", "created_at"]
        read_only_fields = fields


class InviteCreateSerializer(serializers.Serializer):
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=[r for r in CLIENT_ROLES if r != "owner"])


class AcceptInvitationSerializer(serializers.Serializer):
    token = serializers.CharField()
    full_name = serializers.CharField(required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    language = serializers.ChoiceField(choices=["en", "ar"], default="en")
