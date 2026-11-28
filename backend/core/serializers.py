"""Serializer helpers shared by all apps."""
from __future__ import annotations

from typing import Any

from rest_framework import serializers


class BilingualMixin:
    """Collapse ``<f>_en`` / ``<f>_ar`` model columns into ``<f>: {en, ar}`` in the API.

    Declare ``bilingual = ("name", "description")`` on the serializer. The underlying
    model fields must exist as ``name_en`` and ``name_ar`` and be listed in ``Meta.fields``
    (they are removed from the output and re-assembled on input).
    """

    bilingual: tuple[str, ...] = ()

    def to_representation(self, instance):
        data = super().to_representation(instance)
        for base in self.bilingual:
            data[base] = {"en": data.pop(f"{base}_en", ""), "ar": data.pop(f"{base}_ar", "")}
        return data

    def to_internal_value(self, data):
        data = dict(data.items()) if hasattr(data, "items") else dict(data)
        for base in self.bilingual:
            value = data.pop(base, None)
            if isinstance(value, dict):
                if "en" in value:
                    data[f"{base}_en"] = value["en"]
                if "ar" in value:
                    data[f"{base}_ar"] = value["ar"]
        return super().to_internal_value(data)


def bilingual_value(obj: Any, base: str) -> dict[str, str]:
    return {"en": getattr(obj, f"{base}_en", "") or "", "ar": getattr(obj, f"{base}_ar", "") or ""}


class BilingualField(serializers.Serializer):
    en = serializers.CharField(allow_blank=True)
    ar = serializers.CharField(allow_blank=True)
