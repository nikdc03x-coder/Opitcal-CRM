import { Component, type ErrorInfo, type ReactNode } from "react";
import { Alert, Button } from "@mui/material";

type Props = {
  title?: string;
  children: ReactNode;
};

type State = {
  hasError: boolean;
  message: string;
};

export default class SectionErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || "Unexpected rendering error in this section.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("SectionErrorBoundary caught:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <Alert
          severity="error"
          sx={{ borderRadius: 2 }}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => this.setState({ hasError: false, message: "" })}
            >
              Retry
            </Button>
          }
        >
          {this.props.title ? `${this.props.title}: ` : ""}
          {this.state.message}
        </Alert>
      );
    }
    return this.props.children;
  }
}
